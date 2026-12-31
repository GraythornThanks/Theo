from __future__ import annotations

import base64
import re
import sqlite3
from pathlib import Path

from tests.conftest import bootstrap_owner, make_client

# Minimal valid JPEG and PNG byte sequences
TINY_JPEG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x00IEND\xaeB`\x82"
)


def test_auth_rate_limit_password_change_tokens_and_download_ticket(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner_headers, _ = bootstrap_owner(client, "admin", "init1234")

        # Second session from another device
        login2 = client.post("/api/auth/login", json={"username": "admin", "password": "init1234"})
        assert login2.status_code == 200
        second_headers = {"Authorization": f"Bearer {login2.json()['token']}"}

        for endpoint in ("/api/auth/session", "/api/space/snapshot"):
            assert client.get(endpoint, headers=second_headers).json()["expiresAt"] == login2.json()["expiresAt"]

        # Change password revokes other sessions while keeping current session alive
        chg = client.put(
            "/api/auth/password",
            headers=owner_headers,
            json={"currentPassword": "init1234", "newPassword": "newpass5678"},
        )
        assert chg.status_code == 200
        assert client.get("/api/space/snapshot", headers=owner_headers).status_code == 200
        assert client.get("/api/space/snapshot", headers=second_headers).status_code == 401

        # Create API token (tht_ prefix) and login via accessToken
        tok_res = client.post(
            "/api/auth/tokens",
            headers=owner_headers,
            json={"name": "Android 手机", "expiresInDays": 30},
        )
        assert tok_res.status_code == 200
        raw_tok = tok_res.json()["rawToken"]
        tok_id = tok_res.json()["tokenInfo"]["id"]
        assert re.match(r"^tht_[0-9a-f]{48}$", raw_tok)

        tok_login = client.post("/api/auth/login", json={"accessToken": raw_tok})
        assert tok_login.status_code == 200
        assert tok_login.json()["authType"] == "api_token"

        assert tok_login.json()["expiresAt"] == tok_res.json()["tokenInfo"]["expiresAt"]
        token_headers = {"Authorization": f"Bearer {raw_tok}"}
        assert client.get("/api/auth/session", headers=token_headers).json()["expiresAt"] == tok_login.json()["expiresAt"]

        # Revoke API token immediately invalidates it
        rev = client.delete(f"/api/auth/tokens/{tok_id}", headers=owner_headers)
        assert rev.status_code == 200
        assert client.get("/api/space/snapshot", headers={"Authorization": f"Bearer {raw_tok}"}).status_code == 401

        # APK download ticket issuance & Nginx verify-download endpoint
        ticket_res = client.post("/api/auth/download-ticket", headers=owner_headers)
        assert ticket_res.status_code == 200
        ticket = ticket_res.json()["ticket"]
        assert ticket.startswith("dl_")

        assert client.get(f"/api/auth/verify-download?ticket={ticket}").status_code == 200
        assert client.get("/auth/verify-download", headers={"X-Original-URI": f"/downloads/theo.apk?ticket={ticket}"}).status_code == 200
        assert client.get("/api/auth/verify-download?ticket=dl_invalid").status_code == 401

        # Rate limiter triggers 429 after 10 failed login attempts from the same IP
        for _ in range(10):
            r = client.post(
                "/api/auth/login",
                headers={"X-Real-IP": "203.0.113.9"},
                json={"username": "admin", "password": "wrong-password"},
            )
            assert r.status_code == 401
        blocked = client.post(
            "/api/auth/login",
            headers={"X-Real-IP": "203.0.113.9"},
            json={"username": "admin", "password": "newpass5678"},
        )
        assert blocked.status_code == 429

        assert client.get("/api/auth/users", headers=owner_headers).status_code == 404
        assert client.post("/api/auth/users", headers=owner_headers, json={}).status_code == 404
        assert client.post("/api/space/invite-token/rotate", headers=owner_headers).status_code == 404


def test_legacy_member_password_session_and_api_token_are_inactive(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner_headers, _ = bootstrap_owner(client)
        token = client.post("/api/auth/tokens", headers=owner_headers, json={"name": "old"}).json()
        with sqlite3.connect(tmp_path / "theo.db") as db:
            db.execute("UPDATE users SET role='member'")
        assert client.post("/api/auth/login", json={
            "username": "theo_owner", "password": "pass1234"
        }).status_code == 401
        for headers in [owner_headers, {"Authorization": "Bearer " + token["rawToken"]}]:
            assert not client.get("/api/auth/session", headers=headers).json()["authenticated"]
            assert client.get("/api/space/snapshot", headers=headers).status_code == 401
        assert not client.get("/api/auth/bootstrap").json()["needsBootstrap"]


def test_multiple_legacy_owners_require_one_explicit_selection(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        old, _ = bootstrap_owner(client)
        with sqlite3.connect(tmp_path / "theo.db") as db:
            db.execute("""
                INSERT INTO users (id, username, role, password_salt, password_hash,
                                   planner_initialized, created_at, updated_at)
                SELECT 'second', 'liwa', role, password_salt, password_hash,
                       planner_initialized, created_at, updated_at FROM users
            """)
        assert client.get("/api/space/snapshot", headers=old).status_code == 401
        assert client.post("/api/auth/login", json={
            "username": "liwa", "password": "pass1234"
        }).status_code == 401
    with make_client(tmp_path, admin_username="liwa", seed_demo=False) as client:
        assert client.get("/api/space/snapshot", headers=old).status_code == 401
        assert client.post("/api/auth/login", json={
            "username": "theo_owner", "password": "pass1234"
        }).status_code == 401
        response = client.post("/api/auth/login", json={"username": "liwa", "password": "pass1234"})
        assert response.status_code == 200
        assert response.json()["user"]["id"] == "second"


def test_media_upload_deduplication_and_cover_visibility(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)

        # Unauthenticated upload rejected
        assert client.post("/api/media", files={"file": ("dish.jpg", TINY_JPEG, "image/jpeg")}).status_code == 401

        # Multipart JPEG upload
        up1 = client.post(
            "/api/media",
            headers=headers,
            files={"file": ("dish.jpg", TINY_JPEG, "image/jpeg")},
        )
        assert up1.status_code == 200
        body1 = up1.json()
        assert body1["ok"] is True
        assert body1["url"].startswith("/api/media/")
        assert body1["filename"].endswith(".jpg")

        # Content-addressed deduplication returns identical filename
        up2 = client.post(
            "/api/media",
            headers=headers,
            files={"file": ("copy.jpg", TINY_JPEG, "image/jpeg")},
        )
        assert up2.status_code == 200
        assert up2.json()["filename"] == body1["filename"]

        # JSON DataURL PNG upload
        png_b64 = base64.b64encode(TINY_PNG).decode("ascii")
        up_png = client.post(
            "/api/media",
            headers=headers,
            json={"dataUrl": f"data:image/png;base64,{png_b64}"},
        )
        assert up_png.status_code == 200
        assert up_png.json()["filename"].endswith(".png")

        # Reject SVG / XSS payload masquerading as image
        bad_svg = client.post(
            "/api/media",
            headers=headers,
            files={"file": ("xss.jpg", b"<svg onload=alert(1)></svg>", "image/jpeg")},
        )
        assert bad_svg.status_code == 400

        assert client.get(body1["url"]).status_code == 404
        fetched = client.get(body1["url"], headers=headers)
        assert fetched.status_code == 200
        assert fetched.content == TINY_JPEG
        assert fetched.headers["cache-control"] == "no-store"
        client.put("/api/events/dinner", headers=headers, json={"title": "聚餐"})
        share = client.post("/api/events/dinner/invite", headers=headers).json()
        guest = {"X-Invite-Token": share["inviteToken"]}
        url = body1["url"] + "?eventId=dinner"
        assert client.get(url, headers=guest).status_code == 404
        for draft in [True, False]:
            client.put("/api/recipes/dish", headers=headers, json={
                "title": "菜品", "isDraft": draft, "coverImage": body1["url"],
            })
            response = client.get(url, headers=guest)
            assert response.status_code == (404 if draft else 200)
        assert response.content == TINY_JPEG
        assert response.headers["cache-control"] == "no-store"
        client.put("/api/recipes/dish", headers=headers, json={
            "title": "菜品", "showOnMenu": False, "coverImage": body1["url"],
        }).raise_for_status()
        assert client.get(url, headers=guest).status_code == 404
        assert client.get(url, headers=headers).status_code == 200
        # A shared image remains visible if another visible recipe uses it.
        sauce = {"title": "自制辣酱", "tags": ["酱料"], "coverImage": body1["url"]}
        client.put("/api/recipes/sauce", headers=headers, json=sauce).raise_for_status()
        assert client.get(url, headers=guest).status_code == 404
        client.put("/api/recipes/sauce", headers=headers, json={**sauce, "showOnMenu": True}).raise_for_status()
        assert client.get(url, headers=guest).status_code == 200
        client.delete("/api/events/dinner/invite", headers=headers)
        assert client.get(url, headers=guest).status_code == 404

        assert client.get("/api/media/..%2F..%2Fetc%2Fpasswd").status_code == 404
        assert client.get("/api/media/not-a-sha256.jpg").status_code == 404
