from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlmodel import Session, select

from ..config import Settings
from ..deps import get_session, get_settings, require_auth
from ..models import MealEventRecord
from ..schemas import ActiveEventRequest, MealEventPayload, SaveEventsRequest
from ..security import generate_id, generate_invite_token, iso_now
from ..seed import ensure_kitchen_settings
from ..services import AuthContext, guard_edit, normalize_ordered_dishes, serialize_event

router = APIRouter(prefix="/api/events", tags=["events"])


def _upsert_event_record(
    session: Session,
    event_id: str,
    body: MealEventPayload,
    fallback_order: int = 0,
) -> MealEventRecord:
    now = iso_now()
    existing = session.get(MealEventRecord, event_id)
    dishes = normalize_ordered_dishes(body.orderedDishes)
    meal_date = body.mealDate.strip() or date.today().isoformat()
    headcount = max(1, int(body.headcount or 4))

    if existing:
        existing.event_type = body.eventType or "gathering"
        existing.title = body.title.strip() or existing.title
        existing.meal_date = meal_date
        existing.meal_slot = body.mealSlot or "晚餐"
        existing.headcount = headcount
        existing.status = body.status or "open"
        if existing.status == "done" or existing.event_type != "gathering":
            existing.invite_token = None
        existing.ordered_dishes = dishes
        if body.sortOrder is not None:
            existing.sort_order = body.sortOrder
        existing.updated_at = now
        session.add(existing)
        return existing

    rec = MealEventRecord(
        id=event_id,
        event_type=body.eventType or "gathering",
        title=body.title.strip() or "好友聚餐",
        meal_date=meal_date,
        meal_slot=body.mealSlot or "晚餐",
        headcount=headcount,
        status=body.status or "open",
        ordered_dishes=dishes,
        sort_order=body.sortOrder if body.sortOrder is not None else fallback_order,
        created_at=body.createdAt or date.today().isoformat(),
        updated_at=now,
    )
    session.add(rec)
    return rec


@router.get("")
def list_events(
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    rows = session.exec(
        select(MealEventRecord).order_by(MealEventRecord.sort_order, MealEventRecord.meal_date.desc())
    ).all()
    kcfg = ensure_kitchen_settings(session, settings)
    return {
        "ok": True,
        "events": [serialize_event(e) for e in rows],
        "activeEventId": kcfg.active_event_id,
    }


# MUST be declared before PUT /{event_id}
@router.put("/active")
def set_active_event(
    body: ActiveEventRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    kcfg = ensure_kitchen_settings(session, settings)
    kcfg.active_event_id = body.activeEventId.strip()
    kcfg.updated_at = iso_now()
    session.add(kcfg)
    session.commit()
    return {"ok": True, "activeEventId": kcfg.active_event_id}


@router.put("/{event_id}")
def upsert_event(
    event_id: str,
    body: MealEventPayload,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    eid = event_id.strip()
    if not eid:
        return JSONResponse(status_code=400, content={"ok": False, "message": "无效的聚餐 ID"})
    # An offline edit from an older client may still use the previous host label.
    expected = body.ifCurrent
    prior_dishes = expected.get("orderedDishes") if expected else None
    if isinstance(prior_dishes, list) and all(isinstance(dish, dict) for dish in prior_dishes):
        expected = {**expected, "orderedDishes": normalize_ordered_dishes(prior_dishes)}
    guard_edit(session, expected, MealEventRecord, eid, serialize_event)
    rec = _upsert_event_record(session, eid, body)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "event": serialize_event(rec)})


@router.delete("/{event_id}")
def delete_event(
    event_id: str,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    eid = event_id.strip()
    existing = session.get(MealEventRecord, eid)
    if existing:
        session.delete(existing)
        kcfg = ensure_kitchen_settings(session, settings)
        if kcfg.active_event_id == eid:
            next_open = session.exec(
                select(MealEventRecord)
                .where(MealEventRecord.id != eid, MealEventRecord.status != "done")
                .order_by(MealEventRecord.sort_order, MealEventRecord.meal_date.desc())
            ).first()
            kcfg.active_event_id = next_open.id if next_open else ""
            kcfg.updated_at = iso_now()
            session.add(kcfg)
        session.commit()
    return {"ok": True}


@router.put("")
def save_events(
    body: SaveEventsRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    if body.events is not None:
        incoming_ids: set[str] = set()
        for idx, item in enumerate(body.events):
            eid = (item.id or "").strip() or generate_id("evt")
            incoming_ids.add(eid)
            _upsert_event_record(session, eid, item, fallback_order=idx)

        existing_all = session.exec(select(MealEventRecord)).all()
        for rec in existing_all:
            if rec.id not in incoming_ids:
                session.delete(rec)

    if body.activeEventId is not None:
        kcfg = ensure_kitchen_settings(session, settings)
        kcfg.active_event_id = body.activeEventId.strip()
        kcfg.updated_at = iso_now()
        session.add(kcfg)

    session.commit()
    rows = session.exec(
        select(MealEventRecord).order_by(MealEventRecord.sort_order, MealEventRecord.meal_date.desc())
    ).all()
    kcfg = ensure_kitchen_settings(session, settings)
    return {
        "ok": True,
        "events": [serialize_event(e) for e in rows],
        "activeEventId": kcfg.active_event_id,
    }


@router.patch("/{event_id}/status")
def change_status(
    event_id: str,
    status: Literal["open", "locked", "done"] = Body(embed=True),
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    # Locking a dinner must preserve orders submitted since the owner's last refresh.
    session.execute(text("BEGIN IMMEDIATE"))
    event = session.get(MealEventRecord, event_id)
    if not event:
        raise HTTPException(404, "聚餐不存在")
    event.status = status
    if status == "done":
        event.invite_token = None
    event.updated_at = iso_now()
    session.add(event)
    session.commit()
    return {"ok": True, "event": serialize_event(event)}


@router.post("/{event_id}/invite")
def share_event(
    event_id: str,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    session.execute(text("BEGIN IMMEDIATE"))
    event = session.get(MealEventRecord, event_id)
    if not event or event.event_type != "gathering" or event.status != "open":
        return JSONResponse(status_code=409, content={"ok": False, "message": "只能分享开放点菜的聚餐"})
    if not event.invite_token:
        event.invite_token = generate_invite_token()
        session.add(event)
    token = event.invite_token
    session.commit()
    return JSONResponse(content={"ok": True, "eventId": event_id, "inviteToken": token})


@router.delete("/{event_id}/invite")
def revoke_event_invite(
    event_id: str,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    session.execute(text("BEGIN IMMEDIATE"))
    event = session.get(MealEventRecord, event_id)
    if event:
        event.invite_token = None
        session.add(event)
        session.commit()
    return {"ok": True}
