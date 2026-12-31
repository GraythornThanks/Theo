from __future__ import annotations

import secrets
from urllib.parse import parse_qs, urlsplit

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlmodel import Session, select

from ..config import Settings
from ..deps import (
    get_client_ip,
    get_optional_auth,
    get_rate_limiter,
    get_raw_token,
    get_session,
    get_settings,
    get_ticket_store,
    require_auth,
)
from ..models import (
    ApiToken,
    KitchenSettingsRecord,
    User,
    UserSession,
)
from ..schemas import (
    BootstrapRequest,
    ChangePasswordRequest,
    CreateApiTokenRequest,
    LoginRequest,
)
from ..security import (
    DownloadTicketStore,
    LoginRateLimiter,
    format_token_prefix,
    generate_api_token,
    generate_id,
    hash_password,
    hash_token,
    iso_after_days,
    iso_now,
    verify_password,
)
from ..seed import seed_planner_for_user
from ..services import (
    AuthContext,
    authenticate_raw_token,
    build_snapshot_payload,
    get_owner,
    issue_user_session,
    needs_bootstrap,
    serialize_api_token,
)

router = APIRouter(tags=["auth"])


def _extract_ticket_from_uri(uri: str | None) -> str:
    if not uri:
        return ""
    try:
        query = urlsplit(uri).query
        values = parse_qs(query).get("ticket")
        return values[0].strip() if values and values[0] else ""
    except ValueError:
        return ""


@router.get("/api/auth/bootstrap")
def get_bootstrap_status(
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    return {"ok": True, "needsBootstrap": bool(settings.setup_key) and needs_bootstrap(session)}


@router.post("/api/auth/bootstrap")
def bootstrap_owner(
    body: BootstrapRequest,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> JSONResponse:
    session.execute(text("BEGIN IMMEDIATE"))
    if not needs_bootstrap(session):
        return JSONResponse(
            status_code=409,
            content={
                "ok": False,
                "code": "ALREADY_BOOTSTRAPPED",
                "message": "系统已完成初始化，请直接登录",
            },
        )

    if not settings.setup_key or not secrets.compare_digest(
        settings.setup_key.encode(), body.setupKey.encode()
    ):
        return JSONResponse(status_code=403, content={"ok": False, "message": "初始化密钥无效"})

    username = body.username.strip()
    password = body.password.strip()
    if len(username) < 2 or len(username) > 32:
        return JSONResponse(status_code=400, content={"ok": False, "message": "账号名需为 2–32 个字符"})
    if len(password) < 4:
        return JSONResponse(status_code=400, content={"ok": False, "message": "密码至少需要 4 位字符"})

    now = iso_now()
    salt, pwd_hash = hash_password(password)
    user = User(
        id=generate_id("usr"),
        username=username,
        role="owner",
        password_salt=salt,
        password_hash=pwd_hash,
        planner_initialized=False,
        created_at=now,
        updated_at=now,
    )
    session.add(user)
    session.commit()
    session.refresh(user)

    if settings.seed_demo:
        seed_planner_for_user(session, user)
    else:
        user.planner_initialized = True
        session.add(user)
        session.commit()

    session_token, sess_rec = issue_user_session(session, user, body.deviceLabel)
    auth_ctx = AuthContext(
        auth_type="session",
        user_id=user.id,
        username=user.username,
        role=user.role,
        session_id=sess_rec.id,
        expires_at=sess_rec.expires_at,
    )
    payload = build_snapshot_payload(session, auth_ctx)
    payload["token"] = session_token
    payload["needsBootstrap"] = False
    return JSONResponse(status_code=200, content=payload)


@router.get("/api/auth/session")
def get_session_status(
    auth: AuthContext | None = Depends(get_optional_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    boot = bool(settings.setup_key) and needs_bootstrap(session)
    if auth:
        kcfg = session.get(KitchenSettingsRecord, "default")
        return {
            "ok": True,
            "authenticated": True,
            "needsBootstrap": False,
            "role": auth.role,
            "user": auth.user_dict,
            "authType": auth.auth_type,
            "expiresAt": auth.expires_at,
            "friendTaboos": list(kcfg.friend_taboos or []) if kcfg else [],
        }
    return {
        "ok": True,
        "authenticated": False,
        "needsBootstrap": boot,
        "role": "guest",
    }


@router.post("/api/auth/login")
def login(
    body: LoginRequest,
    client_ip: str = Depends(get_client_ip),
    session: Session = Depends(get_session),
    limiter: LoginRateLimiter = Depends(get_rate_limiter),
) -> JSONResponse:
    allowed, retry_seconds = limiter.check(client_ip)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={
                "ok": False,
                "message": f"登录尝试过于频繁，请 {retry_seconds} 秒后再试",
            },
        )

    token_input = body.accessToken.strip()
    if token_input:
        verified = authenticate_raw_token(session, token_input)
        if not verified:
            limiter.record_failure(client_ip)
            return JSONResponse(
                status_code=401,
                content={"ok": False, "message": "访问令牌无效或已过期"},
            )
        limiter.reset(client_ip)
        payload = build_snapshot_payload(session, verified)
        payload["token"] = token_input
        return JSONResponse(status_code=200, content=payload)

    username = body.username.strip()
    password = body.password
    if not username or not password:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "message": "请输入账号和密码"},
        )

    matched = get_owner(session)
    if (
        not matched or matched.username.lower() != username.lower()
        or not verify_password(password, matched.password_salt, matched.password_hash)
    ):
        limiter.record_failure(client_ip)
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "账号或密码不正确"},
        )

    limiter.reset(client_ip)
    session_token, sess_rec = issue_user_session(session, matched, body.deviceLabel)
    auth_ctx = AuthContext(
        auth_type="session",
        user_id=matched.id,
        username=matched.username,
        role=matched.role,
        session_id=sess_rec.id,
        expires_at=sess_rec.expires_at,
    )
    payload = build_snapshot_payload(session, auth_ctx)
    payload["token"] = session_token
    return JSONResponse(status_code=200, content=payload)


@router.post("/api/auth/logout")
def logout(
    raw_token: str = Depends(get_raw_token),
    auth: AuthContext | None = Depends(get_optional_auth),
    session: Session = Depends(get_session),
    ticket_store: DownloadTicketStore = Depends(get_ticket_store),
) -> dict:
    if raw_token:
        digest = hash_token(raw_token)
        sess_rec = session.exec(select(UserSession).where(UserSession.token_hash == digest)).first()
        if sess_rec:
            session.delete(sess_rec)
            session.commit()
    if auth:
        ticket_store.revoke_for_user(auth.user_id)
    return {"ok": True, "authenticated": False, "role": "guest"}


@router.put("/api/auth/password")
def change_password(
    body: ChangePasswordRequest,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    current_password = body.currentPassword
    new_password = (body.newPasscode or body.newPassword).strip()
    if not current_password:
        return JSONResponse(status_code=400, content={"ok": False, "message": "请输入当前密码"})
    if len(new_password) < 4:
        return JSONResponse(status_code=400, content={"ok": False, "message": "新密码至少需要 4 位字符"})

    user = session.get(User, auth.user_id)
    if not user or not verify_password(current_password, user.password_salt, user.password_hash):
        return JSONResponse(status_code=400, content={"ok": False, "message": "当前密码不正确"})

    salt, pwd_hash = hash_password(new_password)
    user.password_salt = salt
    user.password_hash = pwd_hash
    user.updated_at = iso_now()
    session.add(user)

    # Revoke other sessions for this user while keeping current session active
    other_sessions = session.exec(
        select(UserSession).where(UserSession.user_id == user.id)
    ).all()
    for sess_rec in other_sessions:
        if sess_rec.id != auth.session_id:
            session.delete(sess_rec)
    session.commit()
    return JSONResponse(status_code=200, content={"ok": True})


@router.get("/api/auth/tokens")
def list_tokens(
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    stmt = select(ApiToken).where(ApiToken.revoked_at.is_(None), ApiToken.user_id == auth.user_id)
    tokens = session.exec(stmt.order_by(ApiToken.created_at.desc())).all()
    return {"ok": True, "apiTokens": [serialize_api_token(t) for t in tokens]}


@router.post("/api/auth/tokens")
def create_token(
    body: CreateApiTokenRequest,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    name = body.name.strip()[:40]
    if not name:
        return JSONResponse(status_code=400, content={"ok": False, "message": "请填写令牌用途名称"})

    now = iso_now()
    raw_token = generate_api_token()
    expires_at = iso_after_days(body.expiresInDays) if body.expiresInDays > 0 else None
    rec = ApiToken(
        id=generate_id("tok"),
        user_id=auth.user_id,
        username=auth.username,
        name=name,
        token_prefix=format_token_prefix(raw_token),
        token_hash=hash_token(raw_token),
        created_at=now,
        last_used_at=None,
        expires_at=expires_at,
        revoked_at=None,
    )
    session.add(rec)
    session.commit()
    session.refresh(rec)

    stmt = select(ApiToken).where(ApiToken.revoked_at.is_(None), ApiToken.user_id == auth.user_id)
    all_tokens = session.exec(stmt.order_by(ApiToken.created_at.desc())).all()
    return JSONResponse(
        status_code=200,
        content={
            "ok": True,
            "rawToken": raw_token,
            "tokenInfo": serialize_api_token(rec),
            "apiTokens": [serialize_api_token(t) for t in all_tokens],
        },
    )


@router.delete("/api/auth/tokens/{token_id}")
def revoke_token(
    token_id: str,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    clean_id = token_id.strip()
    if not clean_id:
        return JSONResponse(status_code=400, content={"ok": False, "message": "缺少令牌 ID"})

    rec = session.get(ApiToken, clean_id)
    if rec:
        if rec.user_id != auth.user_id:
            return JSONResponse(status_code=403, content={"ok": False, "message": "无权吊销他人令牌"})
        rec.revoked_at = iso_now()
        session.add(rec)
        session.commit()

    stmt = select(ApiToken).where(ApiToken.revoked_at.is_(None), ApiToken.user_id == auth.user_id)
    all_tokens = session.exec(stmt.order_by(ApiToken.created_at.desc())).all()
    return JSONResponse(status_code=200, content={"ok": True, "apiTokens": [serialize_api_token(t) for t in all_tokens]})


@router.post("/api/auth/download-ticket")
def issue_download_ticket(
    auth: AuthContext = Depends(require_auth),
    ticket_store: DownloadTicketStore = Depends(get_ticket_store),
) -> dict:
    raw_ticket, ttl = ticket_store.issue(auth.user_id, auth.username)
    return {"ok": True, "ticket": raw_ticket, "expiresInSeconds": ttl}


@router.api_route("/api/auth/verify-download", methods=["GET", "HEAD"])
@router.api_route("/auth/verify-download", methods=["GET", "HEAD"])
def verify_download(
    request: Request,
    raw_token: str = Depends(get_raw_token),
    session: Session = Depends(get_session),
    ticket_store: DownloadTicketStore = Depends(get_ticket_store),
) -> JSONResponse:
    if raw_token:
        auth = authenticate_raw_token(session, raw_token)
        if auth:
            return JSONResponse(status_code=200, content={"ok": True, "username": auth.username})

    ticket = (
        request.query_params.get("ticket", "").strip()
        or _extract_ticket_from_uri(request.headers.get("x-original-uri"))
    )
    entry = ticket_store.verify(ticket)
    if entry:
        return JSONResponse(status_code=200, content={"ok": True, "username": entry.username})

    return JSONResponse(
        status_code=401,
        content={
            "ok": False,
            "code": "UNAUTHORIZED",
            "message": "请先登录账号后再下载客户端安装包",
        },
    )
