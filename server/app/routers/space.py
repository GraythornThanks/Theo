from __future__ import annotations

from fastapi import APIRouter, Body, Depends
from sqlalchemy import text
from sqlmodel import Session

from ..config import Settings
from ..deps import get_session, get_settings, require_auth
from ..models import User
from ..schemas import DemoActionRequest, KitchenSettingsPatchRequest
from ..seed import clear_demo_data, restore_demo_data
from ..services import AuthContext, build_snapshot_payload
from . import backup
from .kitchen import apply_kitchen_settings_patch

router = APIRouter(prefix="/api/space", tags=["space"])
router.include_router(backup.router)


@router.get("/snapshot")
def get_snapshot(
    since: int | None = None,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    return build_snapshot_payload(session, auth, since)


@router.patch("/meta")
def patch_meta(
    body: KitchenSettingsPatchRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    apply_kitchen_settings_patch(session, settings, body)
    return {"ok": True}


@router.post("/demo/clear")
def clear_space_demo(
    body: DemoActionRequest = Body(default_factory=DemoActionRequest),
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    session.execute(text("BEGIN IMMEDIATE"))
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
    session.execute(text("BEGIN IMMEDIATE"))
    user = session.get(User, auth.user_id)
    if user:
        restore_demo_data(session, settings, user, scope=body.scope)
    return build_snapshot_payload(session, auth)
