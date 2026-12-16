from __future__ import annotations

from pathlib import Path

from tests.conftest import bootstrap_owner, make_client


def test_planner_crud_list_deletion_and_multi_user_isolation(tmp_path: Path):
    with make_client(tmp_path, seed_demo=True) as client:
        owner_headers, owner_boot = bootstrap_owner(client, "alice", "alice1234")
        assert any(l["id"] == "life" for l in owner_boot["plannerLists"])

        # Create second user (bob) who ALSO gets seeded with list id="life" (tests composite PK!)
        res_u = client.post(
            "/api/auth/users",
            headers=owner_headers,
            json={"username": "bob", "password": "bob1234", "role": "member"},
        )
        assert res_u.status_code == 200
        bob_login = client.post("/api/auth/login", json={"username": "bob", "password": "bob1234"})
        assert bob_login.status_code == 200
        bob_headers = {"Authorization": f"Bearer {bob_login.json()['token']}"}
        assert any(l["id"] == "life" for l in bob_login.json()["plannerLists"])

        # Both Alice and Bob create a task with the EXACT same ID "shared-id-1"
        alice_put = client.put(
            "/api/planner/tasks/shared-id-1",
            headers=owner_headers,
            json={
                "title": "Alice 的机密跨日任务",
                "list": "proj",
                "section": "开发",
                "date": "2026-12-16",
                "endDate": "2026-12-19",
                "time": "09:30",
                "dur": 90,
                "pri": 3,
                "tags": ["发布", "P0"],
                "notes": "仅 Alice 可见",
                "items": [{"id": "s1", "text": "子项 A", "done": True}],
                "order": 1.5,
            },
        )
        assert alice_put.status_code == 200
        atask = alice_put.json()["task"]
        assert atask["list"] == "proj"
        assert atask["date"] == "2026-12-16"
        assert atask["endDate"] == "2026-12-19"
        assert atask["dur"] == 90
        assert atask["pri"] == 3
        assert atask["items"][0]["done"] is True

        bob_put = client.put(
            "/api/planner/tasks/shared-id-1",
            headers=bob_headers,
            json={
                "title": "Bob 的私人任务",
                "list": "life",
                "date": "2026-12-17",
                "pri": 1,
            },
        )
        assert bob_put.status_code == 200

        # Bob cannot read, patch, or delete Alice's task
        alice_tasks = client.get("/api/planner/tasks", headers=owner_headers).json()["tasks"]
        bob_tasks = client.get("/api/planner/tasks", headers=bob_headers).json()["tasks"]
        assert next(t for t in alice_tasks if t["id"] == "shared-id-1")["title"] == "Alice 的机密跨日任务"
        assert next(t for t in bob_tasks if t["id"] == "shared-id-1")["title"] == "Bob 的私人任务"

        client.delete("/api/planner/tasks/shared-id-1", headers=bob_headers)
        alice_after = client.get("/api/planner/tasks", headers=owner_headers).json()["tasks"]
        assert any(t["id"] == "shared-id-1" for t in alice_after)

        # Patch task done state
        patched = client.patch(
            "/api/planner/tasks/shared-id-1",
            headers=owner_headers,
            json={"done": True, "pri": 2},
        )
        assert patched.status_code == 200
        assert patched.json()["task"]["done"] is True
        assert patched.json()["task"]["pri"] == 2

        # Deleting Alice's custom list "proj" moves her tasks to "inbox" without touching Bob's lists
        del_list = client.delete("/api/planner/lists/proj", headers=owner_headers)
        assert del_list.status_code == 200
        alice_tasks2 = client.get("/api/planner/tasks", headers=owner_headers).json()["tasks"]
        moved = next(t for t in alice_tasks2 if t["id"] == "shared-id-1")
        assert moved["list"] == "inbox"
        assert moved["section"] is None

        # Habit upsert & bulk replace
        h_put = client.put(
            "/api/planner/habits/h-read",
            headers=owner_headers,
            json={"name": "阅读", "emoji": "📚", "pastel": "lavender", "target": 30, "unit": "分钟", "log": {"2026-12-16": 20}},
        )
        assert h_put.status_code == 200
        assert h_put.json()["habit"]["log"] == {"2026-12-16": 20}

        # Clearing all tasks via bulk replace persists empty state (no zombie re-seed on re-login)
        clr = client.post("/api/planner/tasks/bulk", headers=owner_headers, json={"mode": "replace", "tasks": []})
        assert clr.status_code == 200
        relogin = client.post("/api/auth/login", json={"username": "alice", "password": "alice1234"})
        assert relogin.status_code == 200
        assert relogin.json()["plannerTasks"] == []

        # Reset-demo restores Alice's planner without touching Kitchen recipes
        r_before = len(client.get("/api/recipes", headers=owner_headers).json()["recipes"])
        reset = client.post("/api/planner/reset-demo", headers=owner_headers)
        assert reset.status_code == 200
        assert len(reset.json()["plannerTasks"]) >= 4
        assert len(client.get("/api/recipes", headers=owner_headers).json()["recipes"]) == r_before
