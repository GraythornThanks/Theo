from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse
from sqlmodel import Session, select

from ..config import Settings
from ..deps import get_optional_auth, get_session, get_settings
from ..models.kitchen import KitchenSettingsRecord, MealEventRecord, RecipeRecord
from ..schemas import InviteOrderRequest, InviteTabooRequest
from ..security import generate_id, iso_now
from ..seed import ensure_kitchen_settings
from ..services import (
    AuthContext,
    list_ordered_tags,
    normalize_string_list,
    serialize_event,
    serialize_recipe,
)

# Zero-trust boundary: this module NEVER imports or queries User or Planner* models.
router = APIRouter(prefix="/api/invite", tags=["invite"])


def _resolve_ongoing_event(
    session: Session,
    kcfg: KitchenSettingsRecord,
    requested_event_id: str,
) -> MealEventRecord | None:
    if requested_event_id:
        rec = session.get(MealEventRecord, requested_event_id)
        if rec:
            return rec
    if kcfg.active_event_id:
        rec = session.get(MealEventRecord, kcfg.active_event_id)
        if rec and rec.status != "done":
            return rec
    return session.exec(
        select(MealEventRecord)
        .where(MealEventRecord.status != "done")
        .order_by(MealEventRecord.sort_order, MealEventRecord.meal_date.desc())
    ).first()


@router.get("")
def enter_invite(
    token: str = Query(default=""),
    eventId: str = Query(default=""),
    auth: AuthContext | None = Depends(get_optional_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    kcfg = ensure_kitchen_settings(session, settings)
    clean_token = token.strip()
    if not clean_token or clean_token != kcfg.invite_token:
        return {
            "ok": False,
            "message": "该聚餐邀约链接已失效，请联系主理人获取最新链接",
        }

    event = _resolve_ongoing_event(session, kcfg, eventId.strip())
    events = session.exec(
        select(MealEventRecord).order_by(MealEventRecord.sort_order, MealEventRecord.meal_date.desc())
    ).all()
    # Exclude draft recipes from public guest menu
    recipes = session.exec(
        select(RecipeRecord)
        .where(RecipeRecord.is_draft.is_(False))
        .order_by(RecipeRecord.sort_order, RecipeRecord.updated_at.desc())
    ).all()

    return {
        "ok": True,
        "role": "owner" if auth else "friend",
        "inviteToken": kcfg.invite_token,
        "event": serialize_event(event) if event else None,
        "events": [serialize_event(e) for e in events],
        "recipes": [serialize_recipe(r) for r in recipes],
        "tags": list_ordered_tags(session),
        "friendTaboos": list(kcfg.friend_taboos or []),
    }


@router.post("/taboos")
def add_invite_taboo(
    body: InviteTabooRequest,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    kcfg = ensure_kitchen_settings(session, settings)
    clean_token = body.inviteToken.strip()
    if not clean_token or clean_token != kcfg.invite_token:
        return {"ok": False, "message": "邀约口令已失效，请向主理人获取最新链接"}

    clean_rule = body.tabooRule.strip()
    if clean_rule:
        kcfg.friend_taboos = normalize_string_list([*(kcfg.friend_taboos or []), clean_rule])
        kcfg.updated_at = iso_now()
        session.add(kcfg)
        session.commit()
        session.refresh(kcfg)

    event = _resolve_ongoing_event(session, kcfg, body.eventId.strip())
    return {
        "ok": True,
        "event": serialize_event(event) if event else None,
        "friendTaboos": list(kcfg.friend_taboos or []),
    }


@router.post("/orders")
def mutate_invite_order(
    body: InviteOrderRequest,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> JSONResponse:
    kcfg = ensure_kitchen_settings(session, settings)
    clean_token = body.inviteToken.strip()
    if not clean_token or clean_token != kcfg.invite_token:
        return JSONResponse(
            status_code=200,
            content={"ok": False, "message": "邀约口令已失效，请向主理人获取最新链接"},
        )

    event = _resolve_ongoing_event(session, kcfg, body.eventId.strip())
    recipe_id = body.recipeId.strip()
    now = iso_now()

    if not event and body.op == "orderOrSecond" and recipe_id:
        today = date.today().isoformat()
        event = MealEventRecord(
            id=generate_id("evt"),
            event_type="gathering",
            title="好友点菜",
            meal_date=today,
            meal_slot="晚餐",
            headcount=4,
            status="open",
            ordered_dishes=[],
            sort_order=0,
            created_at=today,
            updated_at=now,
        )
        session.add(event)
        kcfg.active_event_id = event.id
        kcfg.updated_at = now
        session.add(kcfg)

    if not event:
        return JSONResponse(
            status_code=200,
            content={"ok": False, "message": "未找到对应的聚餐场次"},
        )

    if event.status != "open":
        return JSONResponse(
            status_code=200,
            content={
                "ok": False,
                "message": "主理人已截单，暂不可修改菜单",
                "event": serialize_event(event),
            },
        )

    dishes = [dict(d) for d in (event.ordered_dishes or [])]
    diner = (body.orderedBy or "好友").strip() or "好友"

    if body.op == "orderOrSecond" and recipe_id:
        # Reject ordering a draft or nonexistent recipe
        recipe = session.get(RecipeRecord, recipe_id)
        if recipe is not None and recipe.is_draft:
            return JSONResponse(
                status_code=200,
                content={"ok": False, "message": "草稿菜谱暂不支持点菜", "event": serialize_event(event)},
            )

        idx = next((i for i, d in enumerate(dishes) if d.get("recipeId") == recipe_id), -1)
        if idx < 0:
            entry: dict = {
                "recipeId": recipe_id,
                "portions": body.portions if (body.portions and body.portions > 0) else 1,
                "orderedBy": diner,
            }
            if body.note and body.note.strip():
                entry["note"] = body.note.strip()
            dishes.append(entry)
        else:
            existing = dict(dishes[idx])
            names = [n.strip() for n in str(existing.get("orderedBy") or "").split("、") if n.strip()]
            if diner in names:
                remaining = [n for n in names if n != diner]
                if not remaining:
                    dishes.pop(idx)
                else:
                    existing["orderedBy"] = "、".join(remaining)
                    dishes[idx] = existing
            else:
                existing["orderedBy"] = "、".join([*names, diner])
                dishes[idx] = existing

        event.ordered_dishes = dishes
        event.updated_at = now
        session.add(event)
        session.commit()
        session.refresh(event)
        return JSONResponse(status_code=200, content={"ok": True, "event": serialize_event(event)})

    if body.op == "updateNote" and recipe_id:
        for i, d in enumerate(dishes):
            if d.get("recipeId") == recipe_id:
                updated = dict(d)
                if body.note is not None:
                    clean_note = body.note.strip()
                    if clean_note:
                        updated["note"] = clean_note
                    else:
                        updated.pop("note", None)
                if body.portions is not None and body.portions > 0:
                    updated["portions"] = body.portions
                dishes[i] = updated
                event.ordered_dishes = dishes
                event.updated_at = now
                session.add(event)
                session.commit()
                session.refresh(event)
                break
        return JSONResponse(status_code=200, content={"ok": True, "event": serialize_event(event)})

    if body.op == "removeDish" and recipe_id:
        event.ordered_dishes = [d for d in dishes if d.get("recipeId") != recipe_id]
        event.updated_at = now
        session.add(event)
        session.commit()
        session.refresh(event)
        return JSONResponse(status_code=200, content={"ok": True, "event": serialize_event(event)})

    return JSONResponse(
        status_code=400,
        content={"ok": False, "message": f"不支持的操作: {body.op}"},
    )
