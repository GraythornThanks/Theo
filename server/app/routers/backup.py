"""Merge a client-normalized backup in one transaction, without deleting absent rows."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlmodel import Session, select

from ..config import Settings
from ..deps import get_session, get_settings, require_auth
from ..models import (
    FridgeItemRecord, MealEventRecord, Note, PlannerHabit, PlannerList, PlannerTask,
    RecipeRecord, RecipeTagRecord, ShoppingItemRecord, User,
)
from ..schemas import (
    HabitPayload, KitchenSettingsPatchRequest, MealEventPayload, RecipePayload,
    TaskListPayload, TaskPayload,
)
from ..schemas.note import NotePayload
from ..security import generate_id, iso_now
from .notes import save_note
from ..seed import FRIDGE_ZONES, ensure_kitchen_settings
from ..services import AuthContext, build_snapshot_payload, normalize_string_list
from .events import _upsert_event_record
from .kitchen import _set_pantry, _upsert_fridge_record, _upsert_shopping_record
from .planner import _upsert_habit_record, _upsert_list_record, _upsert_task_record
from .recipes import _upsert_recipe_record

router = APIRouter()


class PlannerBackup(BaseModel):
    lists: list[TaskListPayload] = Field(default_factory=list)
    tasks: list[TaskPayload] = Field(default_factory=list)
    habits: list[HabitPayload] = Field(default_factory=list)


class BackupImport(KitchenSettingsPatchRequest):
    planner: PlannerBackup | None = None
    notes: list[NotePayload] = Field(default_factory=list)
    recipes: list[RecipePayload] = Field(default_factory=list)
    events: list[MealEventPayload] = Field(default_factory=list)
    updateExisting: bool = Field(default=False, strict=True)


def _merge_preferences(session: Session, settings: Settings, body: BackupImport) -> None:
    cfg = ensure_kitchen_settings(session, settings, commit=False)
    tags = [*(body.tags or []), *(tag for recipe in body.recipes for tag in recipe.tags)]
    existing = session.exec(select(RecipeTagRecord)).all()
    names = {row.name for row in existing}
    position = max((row.sort_order for row in existing), default=-1) + 1
    for tag in normalize_string_list(tags):
        if tag not in names and tag not in ("全部", "招牌"):
            session.add(RecipeTagRecord(name=tag, sort_order=position, created_at=iso_now()))
            position += 1

    def union(current, incoming):
        return normalize_string_list([*current, *(incoming or [])])

    cfg.friend_taboos = union(cfg.friend_taboos, body.friendTaboos)
    cfg.quick_misc_items = union(cfg.quick_misc_items, body.quickMiscItems)
    cfg.aisle_categories = union(cfg.aisle_categories, body.aisleCategories)
    cfg.ingredient_zone_map = {**(body.ingredientZoneMap or {}), **cfg.ingredient_zone_map}
    picks = dict(cfg.quick_fridge_picks)
    for zone, items in (body.quickFridgePicks or {}).items():
        if zone in FRIDGE_ZONES:
            picks[zone] = union(picks.get(zone, []), items)
    cfg.quick_fridge_picks = picks
    with session.no_autoflush:
        if body.pantryStaples is not None or body.shoppingItems:
            _set_pantry(session, cfg, union(cfg.pantry_staples, body.pantryStaples))
        if session.is_modified(cfg):
            cfg.updated_at = iso_now()


@router.post("/import")
def import_backup(
    body: BackupImport,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    # Decide conflicts against the live database, never a potentially stale client snapshot.
    session.execute(text("BEGIN IMMEDIATE"))
    counts = {"added": 0, "updated": 0, "kept": 0}

    def records(model, rows, *, personal=False):
        seen = set()
        for index, row in enumerate(rows):
            key = (row.id or "").strip()
            if not key or key in seen:
                raise HTTPException(status_code=422, detail="备份中有缺失或重复的记录 ID，未导入")
            seen.add(key)
            if model is PlannerList and key == "inbox":
                continue
            identity = (auth.user_id, key) if personal else key
            exists = session.get(model, identity) is not None
            if exists and not body.updateExisting:
                counts["kept"] += 1
                continue
            counts["updated" if exists else "added"] += 1
            yield key, row, index

    for key, row, _ in records(Note, body.notes, personal=True):
        save_note(session, settings, auth.user_id, row.model_copy(update={"version": generate_id("note")}))
    for key, row, i in records(RecipeRecord, body.recipes):
        _upsert_recipe_record(session, key, row, i)
    for key, row, i in records(MealEventRecord, body.events):
        _upsert_event_record(session, key, row, i)
    for key, row, _ in records(FridgeItemRecord, body.fridgeItems or []):
        _upsert_fridge_record(session, key, row)
    for key, row, i in records(ShoppingItemRecord, body.shoppingItems or []):
        _upsert_shopping_record(session, key, row, i)

    # Flush new meals before task validation resolves linkedEventId.
    session.flush()
    _merge_preferences(session, settings, body)
    if body.planner:
        uid = auth.user_id
        for key, row, i in records(PlannerList, body.planner.lists, personal=True):
            _upsert_list_record(session, uid, key, row, i)
        for key, row, _ in records(PlannerTask, body.planner.tasks, personal=True):
            _upsert_task_record(session, uid, key, row)
        for key, row, i in records(PlannerHabit, body.planner.habits, personal=True):
            _upsert_habit_record(session, uid, key, row, i)
        user = session.get(User, uid)
        if user:
            user.planner_initialized = True

    session.commit()
    return {"counts": counts, "snapshot": build_snapshot_payload(session, auth)}
