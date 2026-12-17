import json
import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.import_liwa import migrate
from app.main import create_app
from app.security import hash_password, hash_token, iso_after_days, iso_now


def make_backup(path):
    now = iso_now()
    salt, digest = hash_password("test-password")
    recipe = {
        "id": "r1", "title": "豆腐", "tags": ["家常"], "isSignature": True,
        "ingredientBowls": [{"id": "b", "name": "主料", "items": ["豆腐"]}],
        "ingredients": [{"rawName": "豆腐", "amount": 2, "unit": "块"}],
        "steps": [{"stepNo": 1, "text": "煎", "timerSeconds": 90}], "updatedAt": now,
    }
    event = {
        "id": "e1", "mealDate": now[:10], "title": "晚餐", "createdAt": now,
        "orderedDishes": [{"recipeId": "r1", "portions": 2, "orderedBy": "客人"}],
    }
    settings = {
        "_initialized": True, "inviteToken": "test-invite", "activeEventId": "e1",
        "tags": ["素菜", "家常"], "pantryStaples": [], "friendTaboos": ["辣"],
        "quickMiscItems": ["纸"], "quickFridgePicks": {"冷藏": ["豆腐"]},
        "fridgeItems": [{"id": "f1", "standardName": "鸡蛋", "quantity": 3}],
        "shoppingItems": [{"id": "s1", "standardName": "豆腐", "totalAmount": None,
                           "checked": True, "sources": ["晚餐"]}],
    }
    with closing(sqlite3.connect(path)) as db, db:
        db.executescript("""
            CREATE TABLE users(id, username, role, password_salt, password_hash, created_at, updated_at);
            CREATE TABLE sessions(id, user_id, token_hash, label, created_at, last_used_at, expires_at);
            CREATE TABLE api_tokens(id, user_id, username, name, token_prefix, token_hash, created_at);
            CREATE TABLE recipes(id, sort_order, updated_at, is_draft, data_json);
            CREATE TABLE events(id, sort_order, meal_date, status, data_json);
            CREATE TABLE space_kv(key, value_json, updated_at);
        """)
        db.execute("INSERT INTO users VALUES ('u','test','owner',?,?,?,?)", (salt, digest, now, now))
        db.execute("INSERT INTO sessions VALUES ('s','u',?,'test',?,?,?)",
                   (hash_token("test-session"), now, now, iso_after_days(1)))
        db.execute("INSERT INTO api_tokens VALUES ('t','u','test','test','test',?,?)",
                   (hash_token("test-api"), now))
        db.execute("INSERT INTO recipes VALUES ('r1',-1,?,0,?)", (now, json.dumps(recipe)))
        db.execute("INSERT INTO events VALUES ('e1',0,?,'open',?)", (now[:10], json.dumps(event)))
        db.executemany("INSERT INTO space_kv VALUES (?,?,?)",
                       [(k, json.dumps(v), now) for k, v in settings.items()])
    return recipe, event, settings


def test_migrated_login_and_snapshot(tmp_path):
    source, target = tmp_path / "kitchen.db", tmp_path / "theo.db"
    recipe, event, settings = make_backup(source)
    before = source.read_bytes()
    migrate(source, target)
    assert source.read_bytes() == before
    with pytest.raises(FileExistsError):
        migrate(source, target)
    with TestClient(create_app(Settings(db_file=target, seed_demo=False))) as client:
        assert not client.get("/api/auth/bootstrap").json()["needsBootstrap"]
        res = client.post("/api/auth/login", json={"username": "test", "password": "test-password"})
        assert res.status_code == 200
        data = res.json()
        assert data["plannerInitialized"] and data["plannerTasks"] == []
        assert len(data["recipes"]) == len(data["events"]) == 1
        for key, item in [("recipes", recipe), ("events", event)]:
            assert {k: data[key][0][k] for k in item} == item
        for key, value in settings.items():
            if key in ("fridgeItems", "shoppingItems"):
                assert {k: data[key][0][k] for k in value[0]} == value[0]
            elif key not in ("_initialized", "inviteToken"):
                assert data[key] == value
        for token in ["test-session", "test-api"]:
            headers = {"Authorization": f"Bearer {token}"}
            assert client.get("/api/space/snapshot", headers=headers).status_code == 200
        assert "inviteToken" not in data
        assert not data["events"][0]["inviteActive"]
        assert client.get("/api/invite?eventId=e1", headers={"X-Invite-Token": "test-invite"}).status_code == 404


def test_unmapped_data_never_published(tmp_path):
    source, target = tmp_path / "kitchen.db", tmp_path / "theo.db"
    make_backup(source)
    with closing(sqlite3.connect(source)) as db, db:
        db.execute("INSERT INTO space_kv VALUES ('extraData','[]','2026-01-01')")
    with pytest.raises(ValueError, match="Unmapped"):
        migrate(source, target)
    assert not target.exists()
