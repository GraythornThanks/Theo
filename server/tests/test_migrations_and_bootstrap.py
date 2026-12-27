from __future__ import annotations

import re
import sqlite3
from pathlib import Path

from alembic import command
from sqlmodel import Session, create_engine

from app.db import build_alembic_config
from app.models import PlannerTask
from app.routers.invite import menu_recipes
from app.services import serialize_task
from tests.conftest import bootstrap_owner, make_client


def test_existing_recipes_follow_guest_menu_defaults_after_upgrade(tmp_path: Path):
    path = tmp_path / "theo.db"
    url = f"sqlite:///{path}"
    command.upgrade(build_alembic_config(url), "0007")
    with sqlite3.connect(path) as db:
        db.executemany(
            "INSERT INTO recipes (id,title,tags,is_public_demo,is_signature,is_draft,note,ingredient_bowls,"
            "ingredients,steps,sort_order,created_at,updated_at) "
            "VALUES (?,?,?,0,0,0,'','[]','[]','[]',0,'2026-01-01','2026-01-01')",
            [("sauce", "红油", '["🥫 酱料"]'), ("dish", "酱烧猪蹄", '["🐷 猪"]')],
        )
    command.upgrade(build_alembic_config(url), "head")
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT count(*) FROM recipes WHERE show_on_menu IS NULL").fetchone() == (2,)
        assert db.execute("SELECT count(*) FROM recipes WHERE idea IS NULL").fetchone() == (2,)
    with Session(create_engine(url)) as session:
        assert [r.id for r in menu_recipes(session)] == ["dish"]


def test_anniversary_upgrade_preserves_type_and_reminder_opt_in(tmp_path: Path):
    path = tmp_path / "theo.db"
    url = f"sqlite:///{path}"
    command.upgrade(build_alembic_config(url), "0011")
    with sqlite3.connect(path) as db:
        db.execute(
            "INSERT INTO users (id,username,role,password_salt,password_hash,planner_initialized,created_at,updated_at) "
            "VALUES ('owner','test','owner','','',1,'2026-01-01','2026-01-01')"
        )
        db.executemany(
            "INSERT INTO planner_tasks (user_id,id,list_id,title,notes,duration_min,priority,done,tags,subtasks,"
            "sort_order,created_at,updated_at,kind,anniversary,start_date,start_time) "
            "VALUES ('owner',?,'inbox','妈妈生日','',60,0,0,'[]','[]',0,'2026-01-01','2026-01-01','event','lunar','1970-05-07',?)",
            [("silent", None), ("timed", "12:30")],
        )
    command.upgrade(build_alembic_config(url), "head")
    with Session(create_engine(url)) as session:
        for key, time, days in [("silent", None, []), ("timed", "12:30", [0])]:
            task = serialize_task(session.get(PlannerTask, ("owner", key)))
            assert task["anniversaryKind"] == "anniversary" and task["anniversary"] == "lunar"
            assert task["date"] == "1970-05-07" and task["time"] == time and task["reminderDays"] == days


def test_habit_upgrade_preserves_existing_days(tmp_path: Path):
    path = tmp_path / "theo.db"
    command.upgrade(build_alembic_config(f"sqlite:///{path}"), "0003")
    with sqlite3.connect(path) as db:
        db.execute(
            "INSERT INTO users (id,username,role,password_salt,password_hash,planner_initialized,created_at,updated_at) "
            "VALUES ('owner','habit_owner','owner','','',1,'2026-01-01','2026-01-01')"
        )
        db.execute(
            "INSERT INTO planner_habits (user_id,id,name,emoji,pastel,target,unit,note,logs,sort_order,updated_at) "
            "VALUES ('owner','water','喝水','💧','ice',4,'杯','',?,0,'2026-01-01')",
            ('{"2026-01-01":2}',),
        )
    command.upgrade(build_alembic_config(f"sqlite:///{path}"), "head")
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT logs, before_fill FROM planner_habits").fetchone() == ('{"2026-01-01":2}', None)
        assert db.execute("SELECT COUNT(*) FROM planner_habit_operations").fetchone() == (0,)


def test_alembic_schema_wal_pragmas_and_first_run_bootstrap(tmp_path: Path):
    with make_client(tmp_path, seed_demo=True) as client:
        # Verify SQLite WAL mode and foreign keys on the created DB
        conn = sqlite3.connect(tmp_path / "theo.db")
        try:
            mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
            assert mode.lower() == "wal"
            tables = {
                row[0]
                for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
            }
            expected_tables = {
                "alembic_version",
                "users",
                "sessions",
                "api_tokens",
                "planner_lists",
                "planner_tasks",
                "planner_habits",
                "recipes",
                "recipe_tags",
                "meal_events",
                "fridge_items",
                "shopping_items",
                "kitchen_settings",
            }
            assert expected_tables.issubset(tables)
        finally:
            conn.close()

        # Empty DB reports needsBootstrap=True
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json() == {"ok": True}
        for route in ["/api/docs", "/api/redoc", "/api/openapi.json"]:
            assert client.get(route).status_code == 404

        denied = client.post("/api/auth/bootstrap", json={
            "username": "visitor", "password": "pass1234", "setupKey": "incorrect"
        })
        assert denied.status_code == 403

        boot_status = client.get("/api/auth/bootstrap")
        assert boot_status.status_code == 200
        assert boot_status.json() == {"ok": True, "needsBootstrap": True}

        sess = client.get("/api/auth/session")
        assert sess.status_code == 200
        assert sess.json()["authenticated"] is False
        assert sess.json()["needsBootstrap"] is True

        # Protected route rejects unauthenticated access
        assert client.get("/api/space/snapshot").status_code == 401

        # First-run bootstrap creates owner, seeds dual-domain demo data, issues ths_ session
        headers, body = bootstrap_owner(client, username="graythorn", password="secret99")
        assert body["ok"] is True
        assert body["authenticated"] is True
        assert body["role"] == "owner"
        assert body["needsBootstrap"] is False
        assert re.match(r"^ths_[0-9a-f]{48}$", body["token"])
        assert body["plannerInitialized"] is True
        assert any(lst["id"] == "life" for lst in body["plannerLists"])
        assert len(body["plannerTasks"]) >= 4
        assert len(body["plannerHabits"]) >= 3
        assert len(body["recipes"]) >= 4
        assert len(body["fridgeItems"]) >= 3
        assert len(body["shoppingItems"]) >= 2

        # Second bootstrap attempt is permanently locked with 409 Conflict
        again = client.post(
            "/api/auth/bootstrap",
            json={"username": "attacker", "password": "hack1234"},
        )
        assert again.status_code == 409
        assert again.json()["code"] == "ALREADY_BOOTSTRAPPED"

        # Subsequent snapshot succeeds with Bearer token
        snap = client.get("/api/space/snapshot", headers=headers)
        assert snap.status_code == 200
        assert snap.json()["user"]["username"] == "graythorn"


def test_env_admin_auto_bootstrap_skips_wizard(tmp_path: Path):
    with make_client(
        tmp_path,
        admin_username="env_owner",
        admin_password="env_password_123",
        seed_demo=True,
    ) as client:
        boot_status = client.get("/api/auth/bootstrap")
        assert boot_status.status_code == 200
        assert boot_status.json()["needsBootstrap"] is False

        login = client.post(
            "/api/auth/login",
            json={"username": "env_owner", "password": "env_password_123"},
        )
        assert login.status_code == 200
        body = login.json()
        assert body["user"]["role"] == "owner"
        assert body["plannerInitialized"] is True
        assert len(body["plannerLists"]) >= 4


def test_empty_database_cannot_be_claimed_without_explicit_setup(tmp_path: Path):
    with make_client(tmp_path, setup_key="") as client:
        assert not client.get("/api/auth/bootstrap").json()["needsBootstrap"]
        assert not client.get("/api/auth/session").json()["needsBootstrap"]
        assert client.post("/api/auth/bootstrap", json={
            "username": "visitor", "password": "pass1234"
        }).status_code == 403


def test_upgrade_preserves_existing_todos_and_completed_records(tmp_path: Path):
    path = tmp_path / "theo.db"
    config = build_alembic_config(f"sqlite:///{path}")
    command.upgrade(config, "0004")
    with sqlite3.connect(path) as db:
        db.execute(
            "INSERT INTO users (id,username,role,password_salt,password_hash,planner_initialized,created_at,updated_at) "
            "VALUES ('owner','task_owner','owner','','',1,'2026-01-01','2026-01-01')"
        )
        db.executemany(
            "INSERT INTO planner_tasks (user_id,id,list_id,title,notes,duration_min,priority,done,done_at,"
            "tags,subtasks,sort_order,created_at,updated_at) "
            "VALUES ('owner',?,'inbox','事项','',60,1,?,?, '[]','[]',0,'2026-01-01','2026-01-01')",
            [("a", 0, None), ("b", 1, "2026-01-02")],
        )
    command.upgrade(config, "head")
    with sqlite3.connect(path) as db:
        assert db.execute(
            "SELECT kind,done,done_at,carryover_ignored,anniversary FROM planner_tasks ORDER BY id"
        ).fetchall() == [
            ("todo", 0, None, 0, None), ("todo", 1, "2026-01-02", 0, None),
        ]
