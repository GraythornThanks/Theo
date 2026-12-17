from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import text
from sqlmodel import Session, select

from ..deps import get_session
from ..models.kitchen import MealEventRecord, RecipeRecord
from ..schemas import InviteOrderRequest, InviteTabooRequest
from ..security import iso_now
from ..services import normalize_string_list

router = APIRouter(prefix="/api/invite", tags=["invite"])


def shared_event(session: Session, event_id: str, token: str, *, writing: bool = False) -> MealEventRecord:
    if writing:
        # Serialize the read/modify/write of the JSON order list with revocation and locking.
        session.execute(text("BEGIN IMMEDIATE"))
    event = session.get(MealEventRecord, event_id) if event_id and token else None
    if (
        not event or event.event_type != "gathering" or event.status not in ("open", "locked")
        or not event.invite_token
        or not secrets.compare_digest(event.invite_token.encode(), token.encode())
    ):
        raise HTTPException(404, "点菜链接无效或已失效，请联系李娃获取新链接")
    if writing and event.status != "open":
        raise HTTPException(409, "李娃已截单，菜单不能再改")
    return event


def _menu_event(event: MealEventRecord, recipe_ids: set[str]) -> dict:
    # Only include fields that diners see. Dish notes and guest dietary reports are private.
    return {
        "id": event.id,
        "title": event.title,
        "mealDate": event.meal_date,
        "mealSlot": event.meal_slot,
        "status": event.status,
        "orderedDishes": [
            {
                "recipeId": dish["recipeId"],
                "portions": dish.get("portions") or 1,
                "orderedBy": dish.get("orderedBy") or "主理人",
            }
            for dish in event.ordered_dishes or []
            if dish.get("recipeId") in recipe_ids
        ],
    }


def _menu_recipe(recipe: RecipeRecord) -> dict:
    return {
        "id": recipe.id,
        "title": recipe.title,
        "coverImage": recipe.cover_image,
        "spiceLevel": recipe.spice_level,
        "tags": list(recipe.tags or []),
        "ingredientNames": normalize_string_list([
            item["standardName"] for item in recipe.ingredients or []
            if item.get("standardName") and item.get("role") != "seasoning"
        ]),
    }


@router.get("")
def enter_invite(
    eventId: str = "",
    invite_token: str = Header(default="", alias="X-Invite-Token"),
    session: Session = Depends(get_session),
) -> dict:
    event = shared_event(session, eventId, invite_token)
    recipes = session.exec(
        select(RecipeRecord)
        .where(RecipeRecord.is_draft.is_(False))
        .order_by(RecipeRecord.sort_order, RecipeRecord.updated_at.desc())
    ).all()
    return {
        "ok": True,
        "event": _menu_event(event, {r.id for r in recipes}),
        "recipes": [_menu_recipe(r) for r in recipes],
        "tags": normalize_string_list([tag for r in recipes for tag in r.tags or []]),
    }


@router.post("/taboos")
def add_invite_taboo(body: InviteTabooRequest, session: Session = Depends(get_session)) -> dict:
    event = shared_event(session, body.eventId, body.inviteToken, writing=True)
    event.guest_taboos = normalize_string_list([*(event.guest_taboos or []), body.tabooRule])
    event.updated_at = iso_now()
    session.add(event)
    session.commit()
    return {"ok": True}


@router.post("/orders")
def mutate_invite_order(body: InviteOrderRequest, session: Session = Depends(get_session)) -> dict:
    event = shared_event(session, body.eventId, body.inviteToken, writing=True)
    recipe_ids = set(session.exec(select(RecipeRecord.id).where(RecipeRecord.is_draft.is_(False))))
    if body.recipeId not in recipe_ids:
        raise HTTPException(400, "这道菜暂不可点")
    diner = body.orderedBy
    if diner in ("李娃", "主理人"):
        raise HTTPException(400, "请换一个昵称")

    dishes = [dict(d) for d in (event.ordered_dishes or [])]
    dish = next((d for d in dishes if d.get("recipeId") == body.recipeId), None)
    if dish is None:
        dishes.append({"recipeId": body.recipeId, "portions": 1, "orderedBy": diner})
    else:
        names = normalize_string_list((dish.get("orderedBy") or "主理人").split("、"))
        if diner in names:
            names.remove(diner)
        else:
            names.append(diner)
        if names:
            dish["orderedBy"] = "、".join(names)
        else:
            dishes.remove(dish)

    event.ordered_dishes = dishes
    event.updated_at = iso_now()
    session.add(event)
    result = _menu_event(event, recipe_ids)
    session.commit()
    return {"ok": True, "event": result}
