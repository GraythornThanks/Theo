from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

from fastapi import HTTPException
from sqlalchemy import text
from sqlmodel import Session, func, select

from .models import (
    ApiToken,
    FridgeItemRecord,
    KitchenSettingsRecord,
    MealEventRecord,
    Note,
    PlannerHabit,
    PlannerList,
    PlannerTask,
    RecipeRecord,
    RecipeTagRecord,
    ShoppingItemRecord,
    User,
    UserSession,
    space_revision,
)
from .security import (
    SESSION_TTL_DAYS,
    generate_id,
    generate_session_token,
    hash_token,
    is_expired,
    iso_after_days,
    iso_now,
)


@dataclass
class AuthContext:
    auth_type: str  # "session" | "api_token"
    user_id: str
    username: str
    role: str
    session_id: str | None = None
    token_id: str | None = None
    token_name: str | None = None
    expires_at: str | None = None

    @property
    def user_dict(self) -> dict[str, str]:
        return {
            "id": self.user_id,
            "username": self.username,
            "role": self.role,
        }


def normalize_string_list(items: list[str] | None) -> list[str]:
    if not items:
        return []
    seen: set[str] = set()
    out: list[str] = []
    for raw in items:
        clean = str(raw or "").strip()
        if not clean or clean in seen:
            continue
        seen.add(clean)
        out.append(clean)
    return out


def needs_bootstrap(session: Session) -> bool:
    count = session.exec(select(func.count()).select_from(User)).one()
    return count == 0


def get_owner(session: Session) -> User | None:
    # Legacy databases may contain multiple owners. Never select one arbitrarily.
    owners = session.exec(select(User).where(User.role == "owner").limit(2)).all()
    if len(owners) == 1:
        return owners[0]
    username = session.info.get("owner_username")
    if username and owners:
        return session.exec(
            select(User).where(User.role == "owner", User.username == username)
        ).one_or_none()
    return None


def issue_user_session(
    session: Session,
    user: User,
    device_label: str = "",
) -> tuple[str, UserSession]:
    now = iso_now()
    raw_token = generate_session_token()
    rec = UserSession(
        id=generate_id("ses"),
        user_id=user.id,
        token_hash=hash_token(raw_token),
        device_label=device_label.strip()[:64],
        created_at=now,
        last_seen_at=now,
        expires_at=iso_after_days(SESSION_TTL_DAYS),
    )
    session.add(rec)
    session.commit()
    session.refresh(rec)
    return raw_token, rec


def authenticate_raw_token(session: Session, raw_token: str) -> AuthContext | None:
    clean = raw_token.strip()
    if not clean:
        return None
    digest = hash_token(clean)
    now = iso_now()

    sess_rec = session.exec(
        select(UserSession).where(UserSession.token_hash == digest)
    ).first()
    if sess_rec:
        if is_expired(sess_rec.expires_at):
            session.delete(sess_rec)
            session.commit()
            return None
        user = get_owner(session)
        if not user or user.id != sess_rec.user_id:
            return None
        if not sess_rec.last_seen_at or sess_rec.last_seen_at[:16] != now[:16]:
            sess_rec.last_seen_at = now
            session.add(sess_rec)
            session.commit()
        return AuthContext(
            auth_type="session",
            user_id=user.id,
            username=user.username,
            role=user.role,
            session_id=sess_rec.id,
            expires_at=sess_rec.expires_at,
        )

    tok_rec = session.exec(
        select(ApiToken).where(ApiToken.token_hash == digest)
    ).first()
    if tok_rec:
        if tok_rec.revoked_at is not None or is_expired(tok_rec.expires_at):
            return None
        user = get_owner(session)
        if not user or user.id != tok_rec.user_id:
            return None
        if not tok_rec.last_used_at or tok_rec.last_used_at[:16] != now[:16]:
            tok_rec.last_used_at = now
            session.add(tok_rec)
            session.commit()
        return AuthContext(
            auth_type="api_token",
            user_id=user.id,
            username=user.username,
            role=user.role,
            token_id=tok_rec.id,
            token_name=tok_rec.name,
            expires_at=tok_rec.expires_at,
        )

    return None


def serialize_api_token(tok: ApiToken) -> dict[str, Any]:
    return {
        "id": tok.id,
        "name": tok.name,
        "username": tok.username,
        "tokenPrefix": tok.token_prefix,
        "createdAt": tok.created_at,
        "lastUsedAt": tok.last_used_at,
        "expiresAt": tok.expires_at,
        "expired": is_expired(tok.expires_at),
    }


def serialize_list(lst: PlannerList) -> dict[str, Any]:
    return {
        "id": lst.id,
        "name": lst.name,
        "emoji": lst.emoji,
        "pastel": lst.pastel,
        "sections": list(lst.sections or []),
        "sortOrder": lst.sort_order,
        "updatedAt": lst.updated_at,
    }


def serialize_task(task: PlannerTask) -> dict[str, Any]:
    # Before birthdays were introduced, a time alone opted into a same-day reminder.
    reminder_days = (task.reminder_days or [0]) if task.start_time else []
    return {
        "id": task.id,
        "kind": task.kind,
        "anniversary": task.anniversary,
        "anniversaryKind": (task.anniversary_kind or "anniversary") if task.anniversary else None,
        "reminderDays": reminder_days if task.anniversary else None,
        "title": task.title,
        "list": task.list_id,
        "section": task.section,
        "date": task.start_date,
        "endDate": task.end_date,
        "time": task.start_time,
        "dur": task.duration_min,
        "pri": task.priority,
        "tags": list(task.tags or []),
        "notes": task.notes,
        "items": list(task.subtasks or []),
        "done": task.done,
        "doneAt": task.done_at,
        "carryoverIgnored": task.carryover_ignored,
        "linkedEventId": task.linked_event_id,
        "created": task.created_at,
        "order": task.sort_order,
        "updatedAt": task.updated_at,
    }


def serialize_habit(habit: PlannerHabit) -> dict[str, Any]:
    return {
        "id": habit.id,
        "name": habit.name,
        "emoji": habit.emoji,
        "pastel": habit.pastel,
        "target": habit.target,
        "unit": habit.unit,
        "note": habit.note,
        "log": dict(habit.logs or {}),
        "beforeFill": dict(habit.before_fill or {}),
        "order": habit.sort_order,
        "updatedAt": habit.updated_at,
    }


def guard_edit(
    session: Session, expected: dict | None, model: type, key: str, serialize: Callable,
) -> None:
    """Compare and write in the same SQLite transaction, including guest updates."""
    if expected is None:
        return
    session.execute(text("BEGIN IMMEDIATE"))
    record = session.get(model, key)
    current = serialize(record) if record else None
    if current is None or any(current.get(field) != value for field, value in expected.items()):
        raise HTTPException(409, detail={
            "code": "EDIT_CONFLICT", "message": "其他设备已修改此内容，请选择要保留的版本",
            "current": current,
        })


def serialize_note(note: Note) -> dict[str, Any]:
    return {
        "id": note.id,
        "text": note.text,
        "images": note.images,
        "tags": note.tags,
        "pinned": note.pinned,
        "item": note.item,
        "createdAt": note.created_at,
        "updatedAt": note.updated_at,
        "version": note.version,
    }


def serialize_recipe(recipe: RecipeRecord) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "id": recipe.id,
        "title": recipe.title,
        "coverImage": recipe.cover_image,
        "isPublicDemo": recipe.is_public_demo,
        "isSignature": recipe.is_signature,
        "isDraft": recipe.is_draft,
        "showOnMenu": recipe.show_on_menu,
        "idea": recipe.idea,
        "baseServings": recipe.base_servings,
        "cookMinutes": recipe.cook_minutes,
        "spiceLevel": recipe.spice_level,
        "tags": list(recipe.tags or []),
        "ingredientBowls": list(recipe.ingredient_bowls or []),
        "ingredients": list(recipe.ingredients or []),
        "steps": list(recipe.steps or []),
        "note": recipe.note,
        "sortOrder": recipe.sort_order,
        "updatedAt": recipe.updated_at,
    }
    return payload


HOST_NAME = "李娃"
HOST_ALIASES = (HOST_NAME, "主理人")


def normalize_ordered_dishes(dishes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Resolve the old host label per diner, including orders seconded by guests."""
    result = []
    for dish in dishes or []:
        diners = str(dish.get("orderedBy") or "").split("、")
        names = normalize_string_list([HOST_NAME if name.strip() in HOST_ALIASES else name for name in diners])
        result.append({**dish, "orderedBy": "、".join(names) or HOST_NAME})
    return result


def serialize_event(evt: MealEventRecord) -> dict[str, Any]:
    return {
        "id": evt.id,
        "eventType": evt.event_type,
        "title": evt.title,
        "mealDate": evt.meal_date,
        "mealSlot": evt.meal_slot,
        "headcount": evt.headcount,
        "orderedDishes": normalize_ordered_dishes(evt.ordered_dishes),
        "inviteActive": bool(evt.invite_token),
        "guestTaboos": list(evt.guest_taboos or []),
        "status": evt.status,
        "sortOrder": evt.sort_order,
        "createdAt": evt.created_at,
        "updatedAt": evt.updated_at,
    }


def serialize_fridge_item(item: FridgeItemRecord) -> dict[str, Any]:
    return {
        "id": item.id,
        "standardName": item.standard_name,
        "category": item.category,
        "zone": item.zone,
        "urgent": item.urgent,
        "note": item.note,
        "quantity": item.quantity,
        "unit": item.unit,
        "expireDate": item.expire_date,
        "updatedAt": item.updated_at,
    }


def serialize_shopping_item(item: ShoppingItemRecord) -> dict[str, Any]:
    return {
        "id": item.id,
        "standardName": item.standard_name,
        "category": item.category,
        "totalAmount": item.total_amount,
        "unit": item.unit,
        "displayAmount": item.display_amount,
        "sources": list(item.sources or []),
        "isStaple": item.is_staple,
        "plan": item.plan,
        "isManual": item.is_manual,
        "nonStockable": item.non_stockable,
        "inFridgeHint": item.in_fridge_hint,
        "checked": item.checked,
        "sortOrder": item.sort_order,
        "updatedAt": item.updated_at,
    }


def serialize_kitchen_settings(cfg: KitchenSettingsRecord) -> dict[str, Any]:
    return {
        "activeEventId": cfg.active_event_id,
        "pantryStaples": list(cfg.pantry_staples or []),
        "aisleCategories": list(cfg.aisle_categories or []),
        "ingredientZoneMap": dict(cfg.ingredient_zone_map or {}),
        "quickMiscItems": list(cfg.quick_misc_items or []),
        "quickFridgePicks": {k: list(v) for k, v in (cfg.quick_fridge_picks or {}).items()},
        "friendTaboos": list(cfg.friend_taboos or []),
        "updatedAt": cfg.updated_at,
    }


def list_ordered_tags(session: Session) -> list[str]:
    rows = session.exec(select(RecipeTagRecord).order_by(RecipeTagRecord.sort_order, RecipeTagRecord.name)).all()
    return [r.name for r in rows]


def build_snapshot_payload(
    session: Session, auth: AuthContext, since: int | None = None,
) -> dict[str, Any]:
    # Read the cursor first. A concurrent commit during the snapshot can
    # cause another refresh, never an unseen change marked as already read.
    revision = session.execute(select(space_revision.c.value)).scalar_one()
    if since == revision:
        return {"unchanged": True, "revision": revision}
    user = session.get(User, auth.user_id)
    planner_lists = session.exec(
        select(PlannerList)
        .where(PlannerList.user_id == auth.user_id)
        .order_by(PlannerList.sort_order, PlannerList.id)
    ).all()
    planner_tasks = session.exec(
        select(PlannerTask)
        .where(PlannerTask.user_id == auth.user_id)
        .order_by(PlannerTask.sort_order, PlannerTask.created_at)
    ).all()
    planner_habits = session.exec(
        select(PlannerHabit)
        .where(PlannerHabit.user_id == auth.user_id)
        .order_by(PlannerHabit.sort_order, PlannerHabit.id)
    ).all()

    recipes = session.exec(
        select(RecipeRecord).order_by(RecipeRecord.sort_order, RecipeRecord.updated_at.desc())
    ).all()
    tags = list_ordered_tags(session)
    events = session.exec(
        select(MealEventRecord).order_by(MealEventRecord.sort_order, MealEventRecord.meal_date.desc())
    ).all()
    fridge_items = session.exec(
        select(FridgeItemRecord).order_by(FridgeItemRecord.urgent.desc(), FridgeItemRecord.updated_at.desc())
    ).all()
    shopping_items = session.exec(
        select(ShoppingItemRecord).order_by(ShoppingItemRecord.sort_order, ShoppingItemRecord.standard_name)
    ).all()
    kcfg = session.get(KitchenSettingsRecord, "default")
    settings_dict = serialize_kitchen_settings(kcfg) if kcfg else {
        "activeEventId": "",
        "pantryStaples": [],
        "aisleCategories": [],
        "ingredientZoneMap": {},
        "quickMiscItems": [],
        "quickFridgePicks": {},
        "friendTaboos": [],
        "updatedAt": iso_now(),
    }

    return {
        "ok": True,
        "revision": revision,
        "authenticated": True,
        "role": auth.role,
        "user": auth.user_dict,
        "authType": auth.auth_type,
        "expiresAt": auth.expires_at,
        "notes": [serialize_note(n) for n in session.exec(select(Note).where(Note.user_id == auth.user_id))],
        # Planner domain (strictly scoped to auth.user_id)
        "plannerInitialized": bool(user.planner_initialized) if user else False,
        "plannerLists": [serialize_list(x) for x in planner_lists],
        "plannerTasks": [serialize_task(x) for x in planner_tasks],
        "plannerHabits": [serialize_habit(x) for x in planner_habits],
        # Private kitchen data for the owner
        "recipes": [serialize_recipe(r) for r in recipes],
        "tags": tags,
        "recipeTags": tags,
        "events": [serialize_event(e) for e in events],
        "activeEventId": settings_dict["activeEventId"],
        "fridgeItems": [serialize_fridge_item(f) for f in fridge_items],
        "shoppingItems": [serialize_shopping_item(s) for s in shopping_items],
        "kitchenSettings": settings_dict,
        # Convenient top-level mirrors for kitchen stores
        "pantryStaples": settings_dict["pantryStaples"],
        "aisleCategories": settings_dict["aisleCategories"],
        "ingredientZoneMap": settings_dict["ingredientZoneMap"],
        "quickMiscItems": settings_dict["quickMiscItems"],
        "quickFridgePicks": settings_dict["quickFridgePicks"],
        "friendTaboos": settings_dict["friendTaboos"],
    }
