from __future__ import annotations

import re
import sqlite3
from pathlib import Path

from tests.conftest import bootstrap_owner, make_client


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
        hdata = health.json()
        assert hdata["storage"] == "sqlite-wal"
        assert hdata["needsBootstrap"] is True
        assert hdata["counts"]["users"] == 0
        assert hdata["counts"]["recipes"] >= 4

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
