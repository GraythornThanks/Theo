from __future__ import annotations

from fastapi import APIRouter, Body, Depends
from sqlmodel import Session

from ..config import Settings
from ..deps import get_session, get_settings, require_auth, require_owner
from ..models import User
from ..schemas import DemoActionRequest, KitchenSettingsPatchRequest
from ..security import generate_invite_token, iso_now
from ..seed import clear_demo_data, ensure_kitchen_settings, restore_demo_data
from ..services import AuthContext, build_snapshot_payload
from .kitchen import apply_kitchen_settings_patch

router = APIRouter(prefix="/api/space", tags=["space"])


@router.get("/snapshot")
def get_snapshot(
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    return build_snapshot_payload(session, auth)


@router.patch("/meta")
def patch_meta(
    body: KitchenSettingsPatchRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    apply_kitchen_settings_patch(session, settings, body)
    return {"ok": True}


@router.post("/invite-token/rotate")
def rotate_invite_token(
    _auth: AuthContext = Depends(require_owner),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    cfg = ensure_kitchen_settings(session, settings)
    cfg.invite_token = generate_invite_token()
    cfg.updated_at = iso_now()
    session.add(cfg)
    session.commit()
    return {"ok": True, "inviteToken": cfg.invite_token}


@router.post("/demo/clear")
def clear_space_demo(
    body: DemoActionRequest = Body(default_factory=DemoActionRequest),
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    user = session.get(User, auth.user_id)
    if user:
        clear_demo_data(session, settings, user, scope=body.scope)
    return build_snapshot_payload(session, auth)


@router.post("/demo/restore")
def restore_space_demo(
    body: DemoActionRequest = Body(default_factory=DemoActionRequest),
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    user = session.get(User, auth.user_id)
    if user:
        restore_demo_data(session, settings, user, scope=body.scope)
    return build_snapshot_payload(session, auth)
