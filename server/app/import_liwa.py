"""Convert a standalone liwa-kitchen SQLite backup into a new Theo database."""

import argparse
import json
import os
import sqlite3
from collections import Counter
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from pydantic.alias_generators import to_snake
from sqlmodel import Session, SQLModel

from .db import create_db_engine, upgrade_db
from .models import (
    ApiToken, FridgeItemRecord, KitchenSettingsRecord, MealEventRecord,
    RecipeRecord, RecipeTagRecord, ShoppingItemRecord, User, UserSession,
)
from .security import iso_now
from .seed import (
    DEFAULT_AISLE_CATEGORIES, DEFAULT_PANTRY_STAPLES, DEFAULT_QUICK_FRIDGE_PICKS,
    DEFAULT_QUICK_MISC_ITEMS,
)


def _record(model: type[SQLModel], data: dict, **defaults) -> SQLModel:
    # Only translate the outer keys. The React client consumes nested JSON as-is.
    fields = {to_snake(k): v for k, v in data.items()}
    unknown = fields.keys() - model.model_fields.keys()
    if unknown:
        raise ValueError(f"Unmapped {model.__name__} fields: {sorted(unknown)}")
    return model.model_validate({**defaults, **fields})


def _records(src: sqlite3.Connection):
    for row in src.execute("SELECT * FROM users"):
        yield User.model_validate(dict(row), update={"planner_initialized": True})
    for row in src.execute("""
        SELECT id, user_id, token_hash, label AS device_label, created_at,
               last_used_at AS last_seen_at, expires_at FROM sessions
    """):
        yield UserSession.model_validate(dict(row))
    for row in src.execute("SELECT * FROM api_tokens"):
        yield ApiToken.model_validate(dict(row))

    for table, model in [("recipes", RecipeRecord), ("events", MealEventRecord)]:
        for row in src.execute(f"SELECT * FROM {table} ORDER BY sort_order, rowid"):
            data = json.loads(row["data_json"])
            if data["id"] != row["id"]:
                raise ValueError(f"Inconsistent {table} ID")
            data["sortOrder"] = row["sort_order"]
            if table == "recipes":
                updated = row["updated_at"]
                data.setdefault("isDraft", bool(row["is_draft"]))
            else:
                data.pop("inviteToken", None)
                updated = data.get("createdAt") or row["meal_date"] or iso_now()
                data.setdefault("mealDate", row["meal_date"])
                data.setdefault("status", row["status"])
            yield _record(model, data, created_at=updated, updated_at=updated)

    kv = {}
    times = {}
    for row in src.execute("SELECT * FROM space_kv"):
        kv[row["key"]] = json.loads(row["value_json"])
        times[row["key"]] = row["updated_at"]
    kv.pop("_initialized", None)
    kv.pop("inviteToken", None)
    for pos, name in enumerate(kv.pop("tags", [])):
        yield RecipeTagRecord(name=name, sort_order=pos, created_at=times["tags"])
    for key, model in [("fridgeItems", FridgeItemRecord), ("shoppingItems", ShoppingItemRecord)]:
        for pos, item in enumerate(kv.pop(key, [])):
            defaults = {"created_at": times[key]} if key == "fridgeItems" else {"sort_order": pos}
            yield _record(model, item, updated_at=times[key], **defaults)
    yield _record(
        KitchenSettingsRecord, kv, updated_at=max(times.values(), default=iso_now()),
        aisle_categories=DEFAULT_AISLE_CATEGORIES, pantry_staples=DEFAULT_PANTRY_STAPLES,
        quick_misc_items=DEFAULT_QUICK_MISC_ITEMS, quick_fridge_picks=DEFAULT_QUICK_FRIDGE_PICKS,
    )


def _check(db: sqlite3.Connection) -> None:
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise ValueError("SQLite integrity check failed")
    if db.execute("PRAGMA foreign_key_check").fetchone():
        raise ValueError("Broken foreign keys")


def migrate(source: Path, target: Path) -> dict[str, int]:
    source = source.resolve(strict=True)
    wal = Path(f"{source}-wal")
    if wal.exists() and wal.stat().st_size:
        raise ValueError("Supply a standalone SQLite backup, not a live WAL database")
    if any(Path(f"{target}{suffix}").exists() for suffix in ("", "-wal", "-shm", "-journal")):
        raise FileExistsError(target)
    with closing(sqlite3.connect(f"{source.as_uri()}?mode=ro&immutable=1", uri=True)) as src:
        _check(src)
        src.row_factory = sqlite3.Row
        rows = list(_records(src))
    if not any(isinstance(r, User) and r.role == "owner" for r in rows):
        raise ValueError("No owner in source database")

    # Publish only a completely migrated, closed database. link() refuses to overwrite.
    target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as tmp:
        staged = Path(tmp).resolve() / "theo.db"
        url = f"sqlite:///{staged}"
        upgrade_db(url)
        engine = create_db_engine(url)
        try:
            with Session(engine) as session, session.begin():
                session.add_all(r for r in rows if isinstance(r, User))
                session.flush()
                session.add_all(r for r in rows if not isinstance(r, User))
        finally:
            engine.dispose()
        with closing(sqlite3.connect(staged)) as db:
            db.execute("PRAGMA journal_mode=DELETE")
            _check(db)
            counts = Counter(r.__tablename__ for r in rows)
            for table, expected in counts.items():
                if db.execute(f"SELECT count(*) FROM {table}").fetchone()[0] != expected:
                    raise ValueError(f"Count mismatch in {table}")
        staged.chmod(0o600)
        os.link(staged, target)
    return dict(counts)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    print(json.dumps(migrate(args.source, args.target)))
