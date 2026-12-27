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


def test_anniversary_roundtrip_and_legacy_updates(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        path = "/api/planner/tasks/birthday"
        event = {"title": "生日", "kind": "event", "date": "2025-01-29", "time": "09:30"}
        annual = {**event, "anniversary": "lunar"}
        for bad in ({"anniversary": "weekly"}, {"endDate": "2025-01-30"}, {"date": "1800-01-01"}, {"title": " "}):
            assert client.put(path, headers=headers, json={**annual, **bad}).status_code == 422
        assert client.put(path, headers=headers, json=annual).json()["task"]["anniversary"] == "lunar"
        assert client.put(path, headers=headers, json=event).json()["task"]["anniversary"] == "lunar"
        saved = client.get("/api/space/snapshot", headers=headers).json()["plannerTasks"]
        assert len(saved) == 1 and saved[0]["date"] == event["date"] and saved[0]["anniversary"] == "lunar"
        imported = client.post("/api/planner/tasks/bulk", headers=headers, json={"mode": "replace", "tasks": saved})
        assert imported.json()["tasks"][0]["anniversary"] == "lunar"
        updated = client.patch(path, headers=headers, json={"anniversary": "solar", "time": None}).json()["task"]
        assert updated["anniversary"] == "solar" and updated["time"] is None
        assert client.patch(path, headers=headers, json={"kind": "todo"}).json()["task"]["anniversary"] is None


def test_birthday_reminders_roundtrip_and_legacy_edits(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        path = "/api/planner/tasks/annual"
        event = {"title": "妈妈", "kind": "event", "date": "1996-01-01", "time": "08:15", "anniversary": "solar"}
        original = client.put(path, headers=headers, json=event).json()["task"]
        assert original["anniversaryKind"] == "anniversary" and original["reminderDays"] == [0]
        for bad in ({"anniversaryKind": "holiday"}, {"reminderDays": [-1]}, {"reminderDays": [0, 3]}):
            assert client.patch(path, headers=headers, json=bad).status_code == 422
        changes = {"anniversaryKind": "birthday", "reminderDays": [7, 1, 7]}
        edited = client.patch(path, headers=headers, json=changes).json()["task"]
        assert edited["reminderDays"] == [1, 7] and edited["anniversaryKind"] == "birthday"
        client.put(path, headers=headers, json={**event, "time": "10:30"}).raise_for_status()
        saved = client.get("/api/space/snapshot", headers=headers).json()["plannerTasks"]
        restored = client.post("/api/planner/tasks/bulk", headers=headers, json={"mode": "replace", "tasks": saved})
        task = restored.json()["tasks"][0]
        assert task["anniversaryKind"] == "birthday" and task["reminderDays"] == [1, 7] and task["time"] == "10:30"
        off = client.patch(path, headers=headers, json={"reminderDays": []}).json()["task"]
        assert off["time"] is None and off["reminderDays"] == []
        on = client.patch(path, headers=headers, json={"time": "07:00"}).json()["task"]
        assert on["reminderDays"] == [0]
        ordinary = client.patch(path, headers=headers, json={"anniversary": None}).json()["task"]
        assert ordinary["anniversaryKind"] is None and ordinary["reminderDays"] is None


def test_carryover_ignore_applies_only_to_the_original_todo_schedule(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        path = "/api/planner/tasks/late"
        todo = {"title": "领取游戏", "date": "2026-01-01"}
        assert client.put(path, headers=headers, json=todo).json()["task"]["carryoverIgnored"] is False
        schedule = {"date": todo["date"], "endDate": None, "kind": "todo", "done": False}
        ignore = {"carryoverIgnored": True, "ifCurrent": schedule}
        assert client.patch(path, headers=headers, json=ignore).status_code == 200
        stale_move = {"date": "2026-01-03", "ifCurrent": {**schedule, "carryoverIgnored": False}}
        assert client.patch(path, headers=headers, json=stale_move).status_code == 409
        saved = client.get("/api/space/snapshot", headers=headers).json()["plannerTasks"][0]
        assert saved["carryoverIgnored"] and saved["doneAt"] is None
        assert all(saved[key] == value for key, value in {**todo, **schedule}.items())

        bulk = client.post("/api/planner/tasks/bulk", headers=headers, json={
            "mode": "replace", "tasks": [saved],
        }).json()["tasks"]
        assert bulk[0]["carryoverIgnored"]
        # Clients predating the flag must preserve it on unrelated replacements.
        legacy = {**todo, "title": "领取本周游戏"}
        assert client.put(path, headers=headers, json=legacy).json()["task"]["carryoverIgnored"]
        extended = client.patch(path, headers=headers, json={"endDate": "2026-01-02"}).json()["task"]
        assert not extended["carryoverIgnored"]
        assert client.patch(path, headers=headers, json=ignore).status_code == 409

        for change in ({"date": "2026-01-03"}, {"date": None}, {"done": True}, {"kind": "event"}):
            client.put(path, headers=headers, json={**todo, "carryoverIgnored": True})
            assert not client.patch(path, headers=headers, json=change).json()["task"]["carryoverIgnored"]


def test_habit_edits_preserve_check_ins_and_reject_stale_or_invalid_changes(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        path = "/api/planner/habits/water"
        day, other = "2026-12-16", "2026-12-17"
        client.put(path, headers=headers, json={
            "name": "喝水", "target": 4, "order": 3, "log": {day: 4}, "beforeFill": {day: 2},
        })
        edit = {"action": "edit", "operationId": "rename", "ifCurrent": {"name": "喝水"}, "name": "饮水"}
        assert client.patch(path, json=edit).status_code == 401
        for field, value in [("target", 0), ("target", 1.5), ("name", " "), ("log", {}), ("pastel", "bad")]:
            invalid = {"action": "edit", "operationId": "bad", field: value, "ifCurrent": {field: 4}}
            assert client.patch(path, headers=headers, json=invalid).status_code == 422
        client.patch(path, headers=headers, json={"action": "increment", "day": other, "operationId": "other"})
        saved = client.patch(path, headers=headers, json=edit).json()["habit"]
        assert saved["name"] == "饮水" and saved["beforeFill"] == {day: 2}
        assert saved["log"] == {day: 4, other: 1} and saved["order"] == 3
        assert client.patch(path, headers=headers, json=edit).json()["habit"] == saved
        stale = client.patch(path, headers=headers, json={**edit, "name": "旧修改", "operationId": "old"})
        assert stale.status_code == 409 and stale.json()["habit"] == saved
        updated = client.patch(path, headers=headers, json={
            "action": "edit", "operationId": "target", "target": 6, "unit": "杯",
            "ifCurrent": {"target": 4, "unit": ""},
        }).json()["habit"]
        assert updated["target"] == 6 and updated["name"] == "饮水" and updated["unit"] == "杯"
        assert updated["log"] == saved["log"] and updated["beforeFill"] == {}
        client.delete(path, headers=headers)
        assert client.patch(path, headers=headers, json=edit).json()["code"] == "HABIT_DELETED"


def test_habit_custom_colors_round_trip(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        path = "/api/planner/habits/tint"
        habit = {"name": "游泳", "pastel": "#96aBcD"}
        assert client.put(path, headers=headers, json=habit).json()["habit"]["pastel"] == "#96aBcD"
        edit = {
            "action": "edit", "operationId": "new-color", "pastel": "#012345",
            "ifCurrent": {"pastel": "#96aBcD"},
        }
        for color in ("#abc", "#112233ff", "#xyzxyz", "var(--color)"):
            assert client.put(path, headers=headers, json={**habit, "pastel": color}).status_code == 422
            assert client.patch(path, headers=headers, json={**edit, "pastel": color}).status_code == 422
        assert client.patch(path, headers=headers, json=edit).json()["habit"]["pastel"] == "#012345"
        saved = client.get("/api/space/snapshot", headers=headers).json()["plannerHabits"][0]
        assert saved["pastel"] == "#012345"
        preset = {**edit, "operationId": "preset", "pastel": "mint", "ifCurrent": {"pastel": "#012345"}}
        assert client.patch(path, headers=headers, json=preset).json()["habit"]["pastel"] == "mint"


def test_habit_day_writes_are_atomic_and_retry_safe(tmp_path: Path):
    from concurrent.futures import ThreadPoolExecutor

    with make_client(tmp_path, seed_demo=False) as client:
        desktop, _ = bootstrap_owner(client)
        login = client.post("/api/auth/login", json={"username": "theo_owner", "password": "pass1234"})
        phone = {"Authorization": f"Bearer {login.json()['token']}"}
        path = "/api/planner/habits/water"
        yesterday, today = "2026-12-16", "2026-12-17"
        original = {"name": "喝水", "target": 4, "log": {today: 1}}
        client.put(path, headers=desktop, json=original)

        def apply(headers, operation, day=today, action="increment"):
            return client.patch(path, headers=headers, json={
                "operationId": operation, "day": day, "action": action,
            })

        assert apply({}, "guest").status_code == 401
        assert apply(phone, "bad-day", "2026-02-30").status_code == 422
        assert apply(desktop, "backfill", yesterday, "fill").status_code == 200
        expected = {yesterday: 4, today: 2}
        assert apply(phone, "one").json()["habit"]["log"] == expected
        assert apply(phone, "one").json()["habit"]["log"] == expected
        assert client.put(path, headers=phone, json=original).status_code == 409

        # Both devices add from 2; a duplicate delivery must not count again.
        with ThreadPoolExecutor(max_workers=2) as pool:
            requests = [pool.submit(apply, desktop, "two"), pool.submit(apply, phone, "three")]
            assert sorted(r.result().json()["habit"]["log"][today] for r in requests) == [3, 4]
        assert apply(phone, "extra").json()["habit"]["log"] == {yesterday: 4, today: 4}
        assert apply(desktop, "clear", action="clear").json()["habit"]["log"] == {yesterday: 4}
        assert apply(phone, "two").json()["habit"]["log"] == {yesterday: 4}


def test_habit_exact_count_checks_only_the_edited_day_and_rejects_stale_writes(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        path = "/api/planner/habits/water"
        day, other = "2026-12-15", "2026-12-16"
        client.put(path, headers=headers, json={"name": "喝水", "target": 4, "log": {day: 1, other: 2}})

        def change(operation, **values):
            return client.patch(path, headers=headers, json={
                "day": day, "action": "set", "operationId": operation, **values,
            })

        assert change("no-count", expectedCount=1).status_code == 422
        assert change("no-expected", count=1).status_code == 422
        for invalid in (-1, 2.5, True, 2147483648):
            assert change("invalid", expectedCount=1, count=invalid).status_code == 422
        assert change("fill", expectedCount=1, count=4).json()["habit"]["beforeFill"] == {day: 1}
        saved = change("actual", expectedCount=4, count=6).json()["habit"]
        assert saved["log"] == {day: 6, other: 2}
        assert not saved.get("beforeFill")
        assert change("fill", expectedCount=1, count=4).json()["habit"] == saved
        conflict = change("stale", expectedCount=4, count=0)
        assert conflict.status_code == 409
        assert conflict.json()["code"] == "HABIT_CHANGED"
        assert conflict.json()["habit"] == saved
        assert change("clear", expectedCount=6, count=0).json()["habit"]["log"] == {other: 2}


def test_habit_fill_restores_partial_count_and_stale_clients_cannot_revive_deletions(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        path = "/api/planner/habits/water"
        day = "2026-12-16"
        original = {"name": "喝水", "target": 4, "log": {day: 2}}
        client.put(path, headers=headers, json=original)
        fill = {"day": day, "action": "fill", "operationId": "fill"}
        undo = {"day": day, "action": "undoFill", "operationId": "undo"}
        assert client.patch(path, headers=headers, json=fill).json()["habit"]["log"][day] == 4
        saved = client.get("/api/space/snapshot", headers=headers).json()["plannerHabits"][0]
        assert saved["beforeFill"] == {day: 2}
        assert client.patch(path, headers=headers, json=fill).json()["habit"] == saved
        assert client.patch(path, headers=headers, json=undo).json()["habit"]["log"] == {day: 2}

        deletion = path + "?operationId=remove"
        assert client.delete(deletion, headers=headers).status_code == 200
        assert client.patch(path, headers=headers, json=fill).json()["code"] == "HABIT_DELETED"
        assert client.put(path, headers=headers, json=original).status_code == 404
        assert client.put(path, headers=headers, json={**original, "restoreOf": "wrong"}).status_code == 404
        assert client.get("/api/planner/habits", headers=headers).json()["habits"] == []
        restored = client.put(path, headers=headers, json={**original, "restoreOf": "remove"})
        assert restored.json()["habit"]["log"] == {day: 2}
        client.delete(deletion, headers=headers)
        assert client.patch(path, headers=headers, json=fill).json()["habit"]["log"] == {day: 2}
        client.delete(path + "?operationId=new", headers=headers)
        assert client.put(path, headers=headers, json={**original, "restoreOf": "remove"}).status_code == 404


def test_event_roundtrip_validation_and_conversion(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        url = "/api/planner/tasks/flight"
        day = "2027-03-01"
        event = {"title": "航班起飞", "date": day, "time": "07:15", "kind": "event"}
        for invalid in ({"date": None}, {"date": "2027-02-30"}, {"time": "24:13"}, {"kind": "other"}):
            assert client.put(url, headers=headers, json={**event, **invalid}).status_code == 422
        task = client.put(url, headers=headers, json={**event, "done": True, "doneAt": day}).json()["task"]
        assert task["kind"] == "event" and task["done"] is False and task["doneAt"] is None
        assert client.patch(url, headers=headers, json={"date": None}).status_code == 422
        # A previous client may send a replacement without kind, or try to finish it.
        legacy = {"title": "航班起飞", "date": day, "time": "08:00"}
        assert client.put(url, headers=headers, json=legacy).json()["task"]["kind"] == "event"
        assert not client.patch(url, headers=headers, json={"done": True}).json()["task"]["done"]
        assert client.patch(url, headers=headers, json={"ifCurrent": {"kind": "todo"}, "done": True}).status_code == 409
        saved = client.get("/api/space/snapshot", headers=headers).json()["plannerTasks"][0]
        assert (saved["kind"], saved["date"], saved["time"], saved["doneAt"]) == ("event", day, "08:00", None)
        todo = client.patch(url, headers=headers, json={"kind": "todo", "done": True}).json()["task"]
        assert todo["kind"] == "todo" and todo["done"] and todo["doneAt"]
        converted = client.patch(url, headers=headers, json={"kind": "event", "time": None}).json()["task"]
        assert converted["kind"] == "event" and not converted["done"] and converted["doneAt"] is None
        bulk = client.post("/api/planner/tasks/bulk", headers=headers, json={
            "mode": "replace", "tasks": [{"id": "event", **event}, {"id": "legacy", **legacy}],
        }).json()["tasks"]
        assert {t["id"]: t["kind"] for t in bulk} == {"event": "event", "legacy": "todo"}
