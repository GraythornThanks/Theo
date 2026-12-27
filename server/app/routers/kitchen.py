from __future__ import annotations

import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from fastapi.responses import JSONResponse
from sqlmodel import Session, delete, select

from ..config import Settings
from ..deps import get_session, get_settings, require_auth
from ..models import (
    FridgeItemRecord,
    KitchenSettingsRecord,
    RecipeTagRecord,
    ShoppingItemRecord,
)
from ..schemas import (
    BulkFridgeRequest,
    BulkShoppingRequest,
    FridgeItemPatchRequest,
    FridgeItemPayload,
    KitchenSettingsPatchRequest,
    PutAwayShoppingRequest,
    RestockShoppingRequest,
    ShoppingItemPatchRequest,
    ShoppingItemPayload,
)
from ..security import generate_id, iso_now
from ..seed import FRIDGE_ZONES, ensure_kitchen_settings
from ..services import (
    AuthContext,
    guard_edit,
    normalize_string_list,
    serialize_fridge_item,
    serialize_kitchen_settings,
    serialize_shopping_item,
)

router = APIRouter(prefix="/api/kitchen", tags=["kitchen"])


def _normalize_zone(zone: str | None) -> str:
    val = (zone or "冷藏").strip()
    return val if val in FRIDGE_ZONES else "冷藏"


def _upsert_fridge_record(session: Session, item_id: str, body: FridgeItemPayload) -> FridgeItemRecord:
    now = iso_now()
    existing = session.get(FridgeItemRecord, item_id)
    std_name = body.standardName.strip()
    zone = _normalize_zone(body.zone)
    if existing:
        if std_name:
            existing.standard_name = std_name
        existing.category = body.category or existing.category
        existing.zone = zone
        existing.urgent = bool(body.urgent)
        existing.note = body.note
        existing.quantity = body.quantity
        existing.unit = body.unit
        existing.expire_date = body.expireDate
        existing.updated_at = now
        session.add(existing)
        return existing

    rec = FridgeItemRecord(
        id=item_id,
        standard_name=std_name or "食材",
        category=body.category or "蔬果区",
        zone=zone,
        urgent=bool(body.urgent),
        note=body.note,
        quantity=body.quantity,
        unit=body.unit,
        expire_date=body.expireDate,
        created_at=now,
        updated_at=now,
    )
    session.add(rec)
    return rec


def _upsert_shopping_record(
    session: Session,
    item_id: str,
    body: ShoppingItemPayload,
    fallback_order: int = 0,
) -> ShoppingItemRecord:
    now = iso_now()
    existing = session.get(ShoppingItemRecord, item_id)
    std_name = body.standardName.strip()
    sources = normalize_string_list(body.sources)
    if existing:
        if std_name:
            existing.standard_name = std_name
        existing.category = body.category or existing.category
        existing.total_amount = body.totalAmount
        existing.unit = body.unit or ""
        existing.display_amount = body.displayAmount or "适量"
        existing.sources = sources
        existing.is_staple = bool(body.isStaple)
        if "plan" in body.model_fields_set:
            existing.plan = body.plan.model_dump(exclude_defaults=True) if body.plan else None
        existing.is_manual = bool(body.isManual)
        existing.non_stockable = bool(body.nonStockable)
        existing.in_fridge_hint = body.inFridgeHint
        existing.checked = bool(body.checked)
        if body.sortOrder is not None:
            existing.sort_order = body.sortOrder
        existing.updated_at = now
        session.add(existing)
        return existing

    rec = ShoppingItemRecord(
        id=item_id,
        standard_name=std_name or "待买项",
        category=body.category or "蔬果区",
        total_amount=body.totalAmount,
        unit=body.unit or "",
        display_amount=body.displayAmount or "适量",
        sources=sources,
        is_staple=bool(body.isStaple),
        plan=body.plan.model_dump(exclude_defaults=True) if body.plan else None,
        is_manual=bool(body.isManual),
        non_stockable=bool(body.nonStockable),
        in_fridge_hint=body.inFridgeHint,
        checked=bool(body.checked),
        sort_order=body.sortOrder if body.sortOrder is not None else fallback_order,
        updated_at=now,
    )
    session.add(rec)
    return rec


def _set_pantry(session: Session, cfg: KitchenSettingsRecord, names: list[str]) -> None:
    """Refresh recipe requirements in the same transaction as the pantry edit."""
    cfg.pantry_staples = normalize_string_list(names)

    # Match the offline pantry rules in src/core/kitchen/pantry.ts.
    aliases = {"马铃薯淀粉": "土豆淀粉", "地瓜淀粉": "红薯淀粉", "甘薯淀粉": "红薯淀粉", "生粉": "淀粉"}
    def starch(name: str) -> str | None:
        value = aliases.get(name, name)
        return value if value.endswith("淀粉") and value != "水淀粉" else None

    available = {kind for name in cfg.pantry_staples if (kind := starch(name))}
    rows = session.exec(select(ShoppingItemRecord).where(
        ShoppingItemRecord.checked.is_(False),
        ShoppingItemRecord.is_manual.is_(False),
    ))
    for row in rows:
        kind = starch(row.standard_name)
        if not kind:
            continue
        covered = bool(available) if kind == "淀粉" else kind in available
        if row.is_staple != covered:
            row.is_staple = covered
            row.updated_at = iso_now()


def apply_kitchen_settings_patch(
    session: Session,
    settings: Settings,
    body: KitchenSettingsPatchRequest,
) -> KitchenSettingsRecord:
    cfg = ensure_kitchen_settings(session, settings)
    now = iso_now()

    if body.tags is not None:
        clean_tags = normalize_string_list(body.tags)
        session.exec(delete(RecipeTagRecord))
        for idx, name in enumerate(clean_tags):
            session.add(RecipeTagRecord(name=name, sort_order=idx, created_at=now))

    if body.fridgeItems is not None:
        session.exec(delete(FridgeItemRecord))
        for item in body.fridgeItems:
            fid = (item.id or "").strip() or generate_id("fr")
            _upsert_fridge_record(session, fid, item)

    if body.shoppingItems is not None:
        session.exec(delete(ShoppingItemRecord))
        for idx, item in enumerate(body.shoppingItems):
            sid = (item.id or "").strip() or generate_id("sh")
            _upsert_shopping_record(session, sid, item, fallback_order=idx)

    if body.activeEventId is not None:
        cfg.active_event_id = body.activeEventId.strip()
    if body.friendTaboos is not None:
        cfg.friend_taboos = normalize_string_list(body.friendTaboos)
    if body.pantryStaples is not None:
        _set_pantry(session, cfg, body.pantryStaples)
    if body.aisleCategories is not None:
        clean_aisles = normalize_string_list(body.aisleCategories)
        if clean_aisles:
            cfg.aisle_categories = clean_aisles
    if body.ingredientZoneMap is not None:
        cfg.ingredient_zone_map = {
            str(k).strip(): str(v).strip()
            for k, v in body.ingredientZoneMap.items()
            if str(k).strip() and str(v).strip()
        }
    if body.quickMiscItems is not None:
        cfg.quick_misc_items = normalize_string_list(body.quickMiscItems)
    if body.quickFridgePicks is not None:
        current = dict(cfg.quick_fridge_picks or {})
        for z in FRIDGE_ZONES:
            if z in body.quickFridgePicks:
                current[z] = normalize_string_list(body.quickFridgePicks[z])
        cfg.quick_fridge_picks = current

    cfg.updated_at = now
    session.add(cfg)
    session.commit()
    session.refresh(cfg)
    return cfg


# ── Fridge (row-level + bulk) ──────────────────────────────────────────────────


@router.get("/fridge")
def list_fridge(
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    rows = session.exec(
        select(FridgeItemRecord).order_by(FridgeItemRecord.urgent.desc(), FridgeItemRecord.updated_at.desc())
    ).all()
    return {"ok": True, "fridgeItems": [serialize_fridge_item(r) for r in rows]}


@router.post("/fridge/bulk")
def bulk_fridge(
    body: BulkFridgeRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    if body.mode == "replace":
        session.exec(delete(FridgeItemRecord))
    for item in body.items:
        fid = (item.id or "").strip() or generate_id("fr")
        _upsert_fridge_record(session, fid, item)
    session.commit()
    rows = session.exec(
        select(FridgeItemRecord).order_by(FridgeItemRecord.urgent.desc(), FridgeItemRecord.updated_at.desc())
    ).all()
    return {"ok": True, "fridgeItems": [serialize_fridge_item(r) for r in rows]}


@router.put("/fridge/{item_id}")
def upsert_fridge_item(
    item_id: str,
    body: FridgeItemPayload,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    fid = item_id.strip()
    if not fid:
        return JSONResponse(status_code=400, content={"ok": False, "message": "无效的冰箱食材 ID"})
    guard_edit(session, body.ifCurrent, FridgeItemRecord, fid, serialize_fridge_item)
    rec = _upsert_fridge_record(session, fid, body)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "item": serialize_fridge_item(rec)})


@router.patch("/fridge/{item_id}")
def patch_fridge_item(
    item_id: str,
    body: FridgeItemPatchRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    rec = session.get(FridgeItemRecord, item_id.strip())
    if not rec:
        return JSONResponse(status_code=404, content={"ok": False, "message": "未找到该冰箱食材"})

    fields = body.model_fields_set
    if "standardName" in fields and body.standardName:
        rec.standard_name = body.standardName.strip()
    if "category" in fields and body.category:
        rec.category = body.category.strip()
    if "zone" in fields and body.zone:
        rec.zone = _normalize_zone(body.zone)
    if "urgent" in fields and body.urgent is not None:
        rec.urgent = bool(body.urgent)
    if "note" in fields:
        rec.note = body.note
    if "quantity" in fields:
        rec.quantity = body.quantity
    if "unit" in fields:
        rec.unit = body.unit
    if "expireDate" in fields:
        rec.expire_date = body.expireDate
    rec.updated_at = iso_now()

    session.add(rec)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "item": serialize_fridge_item(rec)})


@router.delete("/fridge/{item_id}")
def delete_fridge_item(
    item_id: str,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    existing = session.get(FridgeItemRecord, item_id.strip())
    if existing:
        session.delete(existing)
        session.commit()
    return {"ok": True}


# ── Shopping (row-level + bulk + transactional restock) ────────────────────────


@router.get("/shopping")
def list_shopping(
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    rows = session.exec(
        select(ShoppingItemRecord).order_by(ShoppingItemRecord.sort_order, ShoppingItemRecord.standard_name)
    ).all()
    return {"ok": True, "shoppingItems": [serialize_shopping_item(r) for r in rows]}


class ShoppingChange(BaseModel):
    before: ShoppingItemPayload | None
    after: ShoppingItemPayload | None


def _same_shopping_row(record: ShoppingItemPayload | None, expected: ShoppingItemPayload | None) -> bool:
    if record is None or expected is None:
        return record is expected
    # Sorting and automatic aisle corrections can differ from cached data.
    ignore = {"sortOrder", "category"}
    return record.model_dump(exclude=ignore) == expected.model_dump(exclude=ignore)


@router.post("/shopping/reconcile")
def reconcile_shopping(
    changes: list[ShoppingChange],
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    """Apply only previewed changes. A later purchase must survive stale undo."""
    session.execute(text("BEGIN IMMEDIATE"))
    seen = set()
    for change in changes:
        before, after = change.before, change.after
        row = after or before
        key = (row.id or "").strip() if row else ""
        if not key or key in seen or (before and before.id != key):
            raise HTTPException(422, "清单记录无效")
        seen.add(key)
        current = session.get(ShoppingItemRecord, key)
        data = ShoppingItemPayload.model_validate(serialize_shopping_item(current)) if current else None
        if _same_shopping_row(data, after) and (not data or data.category == after.category):
            continue  # A retry after a lost response.
        if not _same_shopping_row(data, before):
            raise HTTPException(409, detail={
                "code": "SHOPPING_CHANGED", "message": "清单已在其他设备更改，请查看最新清单后重新计算",
            })
        if after:
            _upsert_shopping_record(session, key, after.model_copy(update={"plan": after.plan}))
        elif current:
            session.delete(current)
    session.commit()
    return {"ok": True}


@router.post("/shopping/bulk")
def bulk_shopping(
    body: BulkShoppingRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    if body.mode == "replace":
        session.exec(delete(ShoppingItemRecord))
    for idx, item in enumerate(body.items):
        sid = (item.id or "").strip() or generate_id("sh")
        _upsert_shopping_record(session, sid, item, fallback_order=idx)
    session.commit()
    rows = session.exec(
        select(ShoppingItemRecord).order_by(ShoppingItemRecord.sort_order, ShoppingItemRecord.standard_name)
    ).all()
    return {"ok": True, "shoppingItems": [serialize_shopping_item(r) for r in rows]}


@router.post("/shopping/clear-checked")
def clear_checked_shopping(
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    session.exec(
        delete(ShoppingItemRecord).where(
            ShoppingItemRecord.checked.is_(True),
            ShoppingItemRecord.is_staple.is_(False),
        )
    )
    session.commit()
    rows = session.exec(
        select(ShoppingItemRecord).order_by(ShoppingItemRecord.sort_order, ShoppingItemRecord.standard_name)
    ).all()
    return {"ok": True, "shoppingItems": [serialize_shopping_item(r) for r in rows]}


@router.post("/shopping/restock")
def restock_checked_to_fridge(
    body: RestockShoppingRequest | None = None,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    return _put_away(session, settings, body or RestockShoppingRequest())


@router.post("/shopping/put-away")
def put_away_shopping(
    body: PutAwayShoppingRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    return _put_away(session, settings, body)


def _put_away(session: Session, settings: Settings, req: RestockShoppingRequest) -> dict:
    explicit = isinstance(req, PutAwayShoppingRequest)
    pantry = explicit and req.destination == "pantry"
    stmt = select(ShoppingItemRecord).where(ShoppingItemRecord.is_staple.is_(False))
    if not explicit:
        # Older clients only transfer checked rows and clear non-food purchases.
        stmt = stmt.where(ShoppingItemRecord.checked.is_(True))
    if req.itemIds is not None:
        stmt = stmt.where(ShoppingItemRecord.id.in_(req.itemIds))

    selected = session.exec(stmt).all()
    kcfg = ensure_kitchen_settings(session, settings)
    picks = kcfg.quick_fridge_picks or {}
    now = iso_now()

    def _infer_zone(name: str, category: str, existing: FridgeItemRecord | None) -> str:
        if name in req.zoneOverrides:
            return _normalize_zone(req.zoneOverrides[name])
        if existing:
            return existing.zone
        for z in FRIDGE_ZONES:
            if name in (picks.get(z) or []):
                return z
        if category in ("粮油调味", "酒水零食其他"):
            return "常温"
        return "冷藏"

    existing_fridge_by_name = {
        f.standard_name: f for f in session.exec(select(FridgeItemRecord)).all()
    }

    stocked_ids = []
    pantry_names = []
    for shop_item in selected:
        if shop_item.non_stockable:
            if not explicit:
                session.delete(shop_item)
            continue
        name = shop_item.standard_name
        if pantry:
            pantry_names.append(req.starchType if name == "淀粉" and req.starchType else name)
        else:
            existing = existing_fridge_by_name.get(name)
            zone = _infer_zone(name, shop_item.category, existing)
            if existing:
                existing.zone = zone
                existing.updated_at = now
            else:
                existing = FridgeItemRecord(
                    id=(req.fridgeIds.get(name) if explicit else None) or generate_id("fr"),
                    standard_name=name,
                    category=shop_item.category,
                    zone=zone,
                    urgent=False,
                    created_at=now,
                    updated_at=now,
                )
                existing_fridge_by_name[name] = existing
            if shop_item.display_amount and shop_item.display_amount != "适量":
                _merge_fridge_amount(existing, shop_item)
            session.add(existing)
        stocked_ids.append(shop_item.id)
        session.delete(shop_item)

    if pantry_names:
        _set_pantry(session, kcfg, [*(kcfg.pantry_staples or []), *pantry_names])
        kcfg.updated_at = now
        session.add(kcfg)
    session.commit()

    fridge_rows = session.exec(
        select(FridgeItemRecord).order_by(FridgeItemRecord.urgent.desc(), FridgeItemRecord.updated_at.desc())
    ).all()
    shopping_rows = session.exec(
        select(ShoppingItemRecord).order_by(ShoppingItemRecord.sort_order, ShoppingItemRecord.standard_name)
    ).all()
    return {
        "ok": True,
        "restockedCount": len(stocked_ids),
        "stockedIds": stocked_ids,
        "pantryStaples": list(kcfg.pantry_staples or []),
        "fridgeItems": [serialize_fridge_item(r) for r in fridge_rows],
        "shoppingItems": [serialize_shopping_item(r) for r in shopping_rows],
    }


def _merge_fridge_amount(existing: FridgeItemRecord, item: ShoppingItemRecord) -> None:
    """Combine compatible amounts and keep free-form notes and unlike units readable."""
    # Earlier restocks only stored a note, e.g. "3个". Parse complete amounts only.
    def parse_amount(text: str | None) -> tuple[float, str] | None:
        match = re.fullmatch(r"([0-9]+(?:\.[0-9]+)?)\s*([a-zA-Z\u4e00-\u9fa5]*)", (text or "").strip())
        return (float(match[1]), match[2]) if match else None

    old_amount = parse_amount(existing.note)
    quantity, unit = old_amount or (existing.quantity, existing.unit or "")
    added, added_unit = parse_amount(item.display_amount) or (item.total_amount, item.unit)
    prior = f"{quantity:.12g}{unit}" if quantity is not None else ""
    note = existing.note or prior
    if quantity is not None and added is not None and unit == added_unit:
        existing.quantity = round(quantity + added, 6)
        existing.unit = unit or None
        if old_amount or not existing.note:
            existing.note = f"{existing.quantity:.12g}{unit}"
            return
    elif not note:
        existing.quantity, existing.unit = added, added_unit or None
    else:
        existing.quantity, existing.unit = None, None
    existing.note = " + ".join(filter(None, (note, item.display_amount)))


@router.put("/shopping/{item_id}")
def upsert_shopping_item(
    item_id: str,
    body: ShoppingItemPayload,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    sid = item_id.strip()
    if not sid:
        return JSONResponse(status_code=400, content={"ok": False, "message": "无效的买菜项 ID"})
    guard_edit(session, body.ifCurrent, ShoppingItemRecord, sid, serialize_shopping_item)
    rec = _upsert_shopping_record(session, sid, body)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "item": serialize_shopping_item(rec)})


@router.patch("/shopping/{item_id}")
def patch_shopping_item(
    item_id: str,
    body: ShoppingItemPatchRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    rec = session.get(ShoppingItemRecord, item_id.strip())
    if not rec:
        return JSONResponse(status_code=404, content={"ok": False, "message": "未找到该买菜项"})

    fields = body.model_fields_set
    if "standardName" in fields and body.standardName:
        rec.standard_name = body.standardName.strip()
    if "category" in fields and body.category:
        rec.category = body.category.strip()
    if "totalAmount" in fields:
        rec.total_amount = body.totalAmount
    if "unit" in fields and body.unit is not None:
        rec.unit = body.unit
    if "displayAmount" in fields and body.displayAmount is not None:
        rec.display_amount = body.displayAmount
    if "sources" in fields and body.sources is not None:
        rec.sources = normalize_string_list(body.sources)
    if "isStaple" in fields and body.isStaple is not None:
        rec.is_staple = bool(body.isStaple)
    if "plan" in fields:
        rec.plan = body.plan.model_dump(exclude_defaults=True) if body.plan else None
    if "isManual" in fields and body.isManual is not None:
        rec.is_manual = bool(body.isManual)
    if "nonStockable" in fields and body.nonStockable is not None:
        rec.non_stockable = bool(body.nonStockable)
    if "inFridgeHint" in fields:
        rec.in_fridge_hint = body.inFridgeHint
    if "checked" in fields and body.checked is not None:
        rec.checked = bool(body.checked)
    if "sortOrder" in fields and body.sortOrder is not None:
        rec.sort_order = body.sortOrder
    rec.updated_at = iso_now()

    session.add(rec)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "item": serialize_shopping_item(rec)})


@router.delete("/shopping/{item_id}")
def delete_shopping_item(
    item_id: str,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    existing = session.get(ShoppingItemRecord, item_id.strip())
    if existing:
        session.delete(existing)
        session.commit()
    return {"ok": True}


# ── Settings ───────────────────────────────────────────────────────────────────


@router.get("/settings")
def get_kitchen_settings(
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    cfg = ensure_kitchen_settings(session, settings)
    return {"ok": True, "kitchenSettings": serialize_kitchen_settings(cfg)}


@router.patch("/settings")
def patch_kitchen_settings(
    body: KitchenSettingsPatchRequest,
    _auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    cfg = apply_kitchen_settings_patch(session, settings, body)
    return {"ok": True, "kitchenSettings": serialize_kitchen_settings(cfg)}
