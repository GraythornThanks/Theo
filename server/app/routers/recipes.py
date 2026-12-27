from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlmodel import Session, delete, select

from ..deps import get_session, require_auth
from ..models import RecipeRecord, RecipeTagRecord
from ..schemas import BulkRecipesRequest, RecipePayload, SaveRecipeTagsRequest
from ..security import generate_id, iso_now
from ..services import AuthContext, guard_edit, list_ordered_tags, normalize_string_list, serialize_recipe

router = APIRouter(prefix="/api/recipes", tags=["recipes"])


def _normalize_bowls(body: RecipePayload, recipe_id: str) -> list[dict]:
    bowls = [dict(b) for b in (body.ingredientBowls or []) if isinstance(b, dict)]
    if body.condiments:
        clean_condiments = normalize_string_list(body.condiments)
        has_seasoning = any(str(b.get("name") or "").strip() == "调料" for b in bowls)
        if clean_condiments and not has_seasoning:
            bowls.append(
                {
                    "id": f"batch-cond-{recipe_id}",
                    "name": "调料",
                    "items": clean_condiments,
                }
            )
    return bowls


def _upsert_recipe_record(
    session: Session,
    recipe_id: str,
    body: RecipePayload,
    fallback_order: int = 0,
) -> RecipeRecord:
    now = iso_now()
    existing = session.get(RecipeRecord, recipe_id)
    bowls = _normalize_bowls(body, recipe_id)
    note = (body.note if body.note is not None else body.pinnedTip) or ""
    tags = normalize_string_list(body.tags)
    # The inbox item, its draft and the finished recipe share an ID. Older
    # clients may edit a draft without knowing about its private references.
    idea = body.idea.model_dump() if body.idea else None
    if existing and "idea" not in body.model_fields_set:
        idea = existing.idea
    is_draft = body.isDraft or (idea is not None and not any(
        str(step.get("text") or "").strip() for step in body.steps
    ))

    if existing:
        existing.title = body.title.strip() or existing.title
        existing.cover_image = body.coverImage
        existing.is_public_demo = bool(body.isPublicDemo)
        existing.is_signature = bool(body.isSignature)
        existing.is_draft = is_draft
        existing.idea = idea
        # Omission by an older app preserves the choice. Explicit null restores automatic mode.
        if "showOnMenu" in body.model_fields_set:
            existing.show_on_menu = body.showOnMenu
        existing.base_servings = body.baseServings
        existing.cook_minutes = body.cookMinutes
        # Older clients omit this field. Only an explicit null clears the rating.
        if "spiceLevel" in body.model_fields_set:
            existing.spice_level = body.spiceLevel
        existing.note = note
        existing.tags = tags
        existing.ingredient_bowls = bowls
        existing.ingredients = [dict(i) for i in (body.ingredients or []) if isinstance(i, dict)]
        existing.steps = [dict(s) for s in (body.steps or []) if isinstance(s, dict)]
        if body.sortOrder is not None:
            existing.sort_order = body.sortOrder
        existing.updated_at = now
        session.add(existing)
        return existing

    rec = RecipeRecord(
        id=recipe_id,
        title=body.title.strip() or "未命名菜谱",
        cover_image=body.coverImage,
        is_public_demo=bool(body.isPublicDemo),
        is_signature=bool(body.isSignature),
        is_draft=is_draft,
        idea=idea,
        show_on_menu=body.showOnMenu,
        base_servings=body.baseServings,
        cook_minutes=body.cookMinutes,
        spice_level=body.spiceLevel,
        note=note,
        tags=tags,
        ingredient_bowls=bowls,
        ingredients=[dict(i) for i in (body.ingredients or []) if isinstance(i, dict)],
        steps=[dict(s) for s in (body.steps or []) if isinstance(s, dict)],
        sort_order=body.sortOrder if body.sortOrder is not None else fallback_order,
        created_at=now,
        updated_at=now,
    )
    session.add(rec)
    return rec


@router.get("")
def list_recipes(
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    rows = session.exec(
        select(RecipeRecord).order_by(RecipeRecord.sort_order, RecipeRecord.updated_at.desc())
    ).all()
    return {"ok": True, "recipes": [serialize_recipe(r) for r in rows]}


@router.get("/tags")
def get_tags(
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    return {"ok": True, "tags": list_ordered_tags(session)}


# MUST be declared before PUT /{recipe_id}
@router.put("/tags")
def save_tags(
    body: SaveRecipeTagsRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    clean_tags = normalize_string_list(body.tags)
    now = iso_now()
    session.exec(delete(RecipeTagRecord))
    for idx, name in enumerate(clean_tags):
        session.add(RecipeTagRecord(name=name, sort_order=idx, created_at=now))
    session.commit()
    return {"ok": True, "tags": clean_tags}


@router.put("/{recipe_id}")
def upsert_recipe(
    recipe_id: str,
    body: RecipePayload,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    rid = (recipe_id or (body.id or "")).strip()
    if not rid:
        return JSONResponse(status_code=400, content={"ok": False, "message": "无效的菜谱 ID"})
    guard_edit(session, body.ifCurrent, RecipeRecord, rid, serialize_recipe)
    rec = _upsert_recipe_record(session, rid, body)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "recipe": serialize_recipe(rec)})


@router.delete("/{recipe_id}")
def delete_recipe(
    recipe_id: str,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    existing = session.get(RecipeRecord, recipe_id.strip())
    if existing:
        session.delete(existing)
        session.commit()
    return {"ok": True}


@router.post("/bulk")
def bulk_recipes(
    body: BulkRecipesRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    if body.mode == "replace":
        session.exec(delete(RecipeRecord))

    count = 0
    for idx, item in enumerate(body.recipes):
        rid = (item.id or "").strip() or generate_id("rcp")
        _upsert_recipe_record(session, rid, item, fallback_order=idx)
        count += 1

    session.commit()
    rows = session.exec(
        select(RecipeRecord).order_by(RecipeRecord.sort_order, RecipeRecord.updated_at.desc())
    ).all()
    return {"ok": True, "count": count, "recipes": [serialize_recipe(r) for r in rows]}
