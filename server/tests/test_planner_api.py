from __future__ import annotations

from pathlib import Path

from tests.conftest import bootstrap_owner, make_client


def test_planner_crud_list_deletion_and_anonymous_isolation(tmp_path: Path):
    with make_client(tmp_path, seed_demo=True) as client:
        owner_headers, owner_boot = bootstrap_owner(client, "alice", "alice1234")
        assert any(l["id"] == "life" for l in owner_boot["plannerLists"])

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

        # Only the owner can see or change a task.
        assert client.get("/api/planner/tasks").status_code == 401
        assert client.patch("/api/planner/tasks/shared-id-1", json={"done": True}).status_code == 401
        assert client.delete("/api/planner/tasks/shared-id-1").status_code == 401
        alice_tasks = client.get("/api/planner/tasks", headers=owner_headers).json()["tasks"]
        assert next(t for t in alice_tasks if t["id"] == "shared-id-1")["title"] == "Alice 的机密跨日任务"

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

        # Deleting Alice's custom list "proj" moves her tasks to "inbox"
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


def test_undo_only_updates_unchanged_fields_across_sessions(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        desktop, _ = bootstrap_owner(client)
        login = client.post("/api/auth/login", json={"username": "theo_owner", "password": "pass1234"})
        phone = {"Authorization": f"Bearer {login.json()['token']}"}
        path = "/api/planner/tasks/matrix"
        client.put(path, headers=desktop, json={"title": "聚餐", "pri": 3})
        client.patch(path, headers=phone, json={"pri": 2})
        edit = {"title": "确认聚餐人数", "notes": "六人桌", "tags": ["周末"]}
        client.patch(path, headers=desktop, json=edit)
        client.put("/api/planner/tasks/new", headers=desktop, json={"title": "核对菜单"})

        undo = {"pri": 3, "ifCurrent": {"pri": 2}}
        restored = client.patch(path, headers=phone, json=undo)
        assert restored.status_code == 200
        task = restored.json()["task"]
        assert task["pri"] == 3
        assert all(task[k] == v for k, v in edit.items())

        client.patch(path, headers=phone, json={"pri": 2})
        client.patch(path, headers=desktop, json={"pri": 1})
        conflict = client.patch(path, headers=phone, json=undo)
        assert conflict.status_code == 409
        assert conflict.json()["code"] == "TASK_CHANGED"
        assert conflict.json()["task"]["pri"] == 1
        tasks = client.get("/api/planner/tasks", headers=desktop).json()["tasks"]
        assert {t["id"]: t["pri"] for t in tasks} == {"matrix": 1, "new": 0}

        client.delete(path, headers=desktop)
        assert client.patch(path, headers=phone, json=undo).status_code == 404
        assert [t["id"] for t in client.get("/api/planner/tasks", headers=desktop).json()["tasks"]] == ["new"]
