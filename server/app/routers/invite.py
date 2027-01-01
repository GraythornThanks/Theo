from __future__ import annotations

import re
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import load_only
from sqlmodel import Session, select

from ..deps import get_session
from ..models.kitchen import MealEventRecord, RecipeRecord
from ..schemas import InviteOrderRequest, InviteTabooRequest
from ..security import iso_now
from ..services import HOST_ALIASES, normalize_ordered_dishes, normalize_string_list

router = APIRouter(prefix="/api/invite", tags=["invite"])


_SAUCE_LABELS = ("酱料", "纯酱料", "酱", "酱汁", "蘸酱", "蘸料", "蘸汁", "蘸水", "料汁", "调味汁", "调味酱")


def _show_on_menu(recipe: RecipeRecord) -> bool:
    if recipe.show_on_menu is not None:
        return recipe.show_on_menu
    # Keep in sync with src/core/kitchen/menuVisibility.ts. Categories take priority
    # so a dish served with a sauce (e.g. 牛肋条配东北苏子酱) stays on the menu.
    labels = [re.sub(r"^\W+", "", tag.strip()) for tag in recipe.tags or [] if tag.strip()]
    if labels:
        return any(label not in _SAUCE_LABELS for label in labels)
    title = recipe.title.strip()
    return not title.endswith(_SAUCE_LABELS) or "配" in title or "佐" in title


def menu_recipes(
    session: Session, *, details: bool = False, cover_image: str | None = None,
) -> list[RecipeRecord]:
    """Apply the same guest policy to menu details, orders and shared covers."""
    columns = [RecipeRecord.id, RecipeRecord.title, RecipeRecord.tags, RecipeRecord.show_on_menu]
    query = select(RecipeRecord).where(RecipeRecord.is_draft.is_(False))
    if cover_image is not None:
        query = query.where(RecipeRecord.cover_image == cover_image)
    if details:
        columns.extend([RecipeRecord.cover_image, RecipeRecord.spice_level, RecipeRecord.ingredients])
        query = query.order_by(RecipeRecord.sort_order, RecipeRecord.updated_at.desc())
    return [recipe for recipe in session.exec(query.options(load_only(*columns))) if _show_on_menu(recipe)]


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
                "orderedBy": dish["orderedBy"],
            }
            for dish in normalize_ordered_dishes(event.ordered_dishes)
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
    recipes = menu_recipes(session, details=True)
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
    recipe_ids = {r.id for r in menu_recipes(session)}
    if body.recipeId not in recipe_ids:
        raise HTTPException(400, "这道菜暂不可点")
    diner = body.orderedBy
    if diner in HOST_ALIASES:
        raise HTTPException(400, "请换一个昵称")

    dishes = normalize_ordered_dishes(event.ordered_dishes)
    dish = next((d for d in dishes if d.get("recipeId") == body.recipeId), None)
    if dish is None:
        dishes.append({"recipeId": body.recipeId, "portions": 1, "orderedBy": diner})
    else:
        names = dish["orderedBy"].split("、")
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
