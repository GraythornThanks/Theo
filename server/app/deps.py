from __future__ import annotations

from collections.abc import Generator

from fastapi import Depends, HTTPException, Request
from sqlmodel import Session

from .config import Settings
from .security import DownloadTicketStore, LoginRateLimiter, extract_bearer_token
from .services import AuthContext, authenticate_raw_token


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_session(request: Request) -> Generator[Session, None, None]:
    with Session(request.app.state.engine) as session:
        yield session


def get_rate_limiter(request: Request) -> LoginRateLimiter:
    return request.app.state.rate_limiter


def get_ticket_store(request: Request) -> DownloadTicketStore:
    return request.app.state.ticket_store


def get_client_ip(request: Request) -> str:
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else ""


def get_raw_token(request: Request) -> str:
    return extract_bearer_token(request.headers.get("authorization"))


def get_optional_auth(
    request: Request,
    session: Session = Depends(get_session),
) -> AuthContext | None:
    raw_token = get_raw_token(request)
    if not raw_token:
        return None
    return authenticate_raw_token(session, raw_token)


def require_auth(
    auth: AuthContext | None = Depends(get_optional_auth),
) -> AuthContext:
    if not auth:
        raise HTTPException(
            status_code=401,
            detail={
                "ok": False,
                "code": "UNAUTHORIZED",
                "authenticated": False,
                "role": "guest",
                "message": "请先登录账号",
            },
        )
    return auth


def require_owner(
    auth: AuthContext = Depends(require_auth),
) -> AuthContext:
    if auth.role != "owner":
        raise HTTPException(
            status_code=403,
            detail={
                "ok": False,
                "code": "FORBIDDEN",
                "message": "仅主理人账号可执行此操作",
            },
        )
    return auth
