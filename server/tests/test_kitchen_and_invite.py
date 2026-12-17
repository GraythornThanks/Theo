from __future__ import annotations

from pathlib import Path

from tests.conftest import bootstrap_owner, make_client


def test_optional_recipe_spice_level(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, boot = bootstrap_owner(client)
        path = "/api/recipes/chili"
        recipe = {"id": "chili", "title": "辣子鸡", "isDraft": True, "spiceLevel": 1}
        draft = client.put(path, headers=headers, json=recipe)
        assert draft.json()["recipe"]["spiceLevel"] == 1
        recipe.update(isDraft=False, spiceLevel=2)
        client.put(path, headers=headers, json=recipe).raise_for_status()
        snapshot = client.get("/api/space/snapshot", headers=headers).json()
        assert snapshot["recipes"][0]["spiceLevel"] == 2

        recipe["spiceLevel"] = 3
        client.post(
            "/api/recipes/bulk", headers=headers, json={"mode": "upsert", "recipes": [recipe]}
        ).raise_for_status()
        invite = client.get("/api/invite", params={"token": boot["inviteToken"]}).json()
        assert invite["recipes"][0]["spiceLevel"] == 3

        for invalid in (0, 4, 1.5, True, "2"):
            res = client.put(path, headers=headers, json={**recipe, "spiceLevel": invalid})
            assert res.status_code == 422

        # A client without the field must not accidentally clear an existing level.
        del recipe["spiceLevel"]
        saved = client.put(path, headers=headers, json=recipe)
        assert saved.json()["recipe"]["spiceLevel"] == 3
        client.put(path, headers=headers, json={**recipe, "spiceLevel": None}).raise_for_status()
        assert client.get("/api/recipes", headers=headers).json()["recipes"][0]["spiceLevel"] is None


def test_kitchen_recipes_events_fk_cascade_fridge_and_transactional_restock(tmp_path: Path):
    with make_client(tmp_path, seed_demo=True) as client:
        headers, boot = bootstrap_owner(client)

        # Save ordered recipe tags (must not collide with PUT /api/recipes/{recipe_id})
        tags_res = client.put("/api/recipes/tags", headers=headers, json={"tags": ["🐮 牛肉", "🐟 鱼", "🥬 素菜"]})
        assert tags_res.status_code == 200
        assert tags_res.json()["tags"] == ["🐮 牛肉", "🐟 鱼", "🥬 素菜"]

        # Upsert recipe with physical bowls & draft status
        rcp = client.put(
            "/api/recipes/rcp-custom-1",
            headers=headers,
            json={
                "title": "糖醋小排",
                "isSignature": True,
                "isDraft": False,
                "tags": ["🐷 猪肉"],
                "ingredientBowls": [
                    {"id": "b1", "name": "腌肉碗", "items": ["肋排 500g 焯水"]},
                    {"id": "b2", "name": "料汁碗", "items": ["生抽 2勺", "香醋 3勺", "冰糖 40g"]},
                ],
                "steps": [{"stepNo": 1, "text": "小火炒糖色至枣红色", "heat": "小火", "timerSeconds": 120}],
            },
        )
        assert rcp.status_code == 200
        assert rcp.json()["recipe"]["title"] == "糖醋小排"

        # Create MealEvent & link a PlannerTask to it
        evt = client.put(
            "/api/events/evt-banquet-9",
            headers=headers,
            json={
                "title": "跨年火锅局",
                "mealDate": "2026-12-31",
                "mealSlot": "晚餐",
                "headcount": 6,
                "status": "open",
                "orderedDishes": [{"recipeId": "rcp-custom-1", "portions": 2, "orderedBy": "主理人"}],
            },
        )
        assert evt.status_code == 200
        assert client.put("/api/events/active", headers=headers, json={"activeEventId": "evt-banquet-9"}).status_code == 200

        prep_task = client.put(
            "/api/planner/tasks/t-prep-banquet",
            headers=headers,
            json={
                "title": "筹备「跨年火锅局」",
                "list": "life",
                "date": "2026-12-30",
                "endDate": "2026-12-31",
                "linkedEventId": "evt-banquet-9",
            },
        )
        assert prep_task.status_code == 200
        assert prep_task.json()["task"]["linkedEventId"] == "evt-banquet-9"

        # Deleting the MealEvent cascades ON DELETE SET NULL without deleting the task
        assert client.delete("/api/events/evt-banquet-9", headers=headers).status_code == 200
        tasks = client.get("/api/planner/tasks", headers=headers).json()["tasks"]
        still_there = next(t for t in tasks if t["id"] == "t-prep-banquet")
        assert still_there["linkedEventId"] is None

        # Nonexistent linkedEventId degrades gracefully to None (offline queue safety)
        stale_link = client.put(
            "/api/planner/tasks/t-stale-link",
            headers=headers,
            json={"title": "离线过期关联", "linkedEventId": "evt-does-not-exist"},
        )
        assert stale_link.status_code == 200
        assert stale_link.json()["task"]["linkedEventId"] is None

        # Row-level Fridge CRUD: add, toggle urgent, move zone
        f_put = client.put(
            "/api/kitchen/fridge/fr-fish",
            headers=headers,
            json={"standardName": "鲫鱼", "category": "水产区", "zone": "冷藏", "urgent": False},
        )
        assert f_put.status_code == 200
        f_patch = client.patch(
            "/api/kitchen/fridge/fr-fish",
            headers=headers,
            json={"urgent": True, "zone": "冷冻"},
        )
        assert f_patch.status_code == 200
        assert f_patch.json()["item"]["urgent"] is True
        assert f_patch.json()["item"]["zone"] == "冷冻"

        # Shopping row-level check + transactional restock to 3-zone fridge
        client.put(
            "/api/kitchen/shopping/sh-buy-1",
            headers=headers,
            json={"standardName": "排骨", "category": "肉禽蛋", "displayAmount": "500g", "checked": False},
        )
        client.put(
            "/api/kitchen/shopping/sh-buy-paper",
            headers=headers,
            json={"standardName": "厨房纸", "category": "酒水零食其他", "displayAmount": "2卷", "nonStockable": True, "checked": True},
        )
        chk = client.patch("/api/kitchen/shopping/sh-buy-1", headers=headers, json={"checked": True})
        assert chk.status_code == 200
        assert chk.json()["item"]["checked"] is True

        restock = client.post(
            "/api/kitchen/shopping/restock",
            headers=headers,
            json={"zoneOverrides": {"排骨": "冷冻"}},
        )
        assert restock.status_code == 200
        rdata = restock.json()
        assert rdata["restockedCount"] == 1  # 厨房纸 is nonStockable so skipped from fridge but cleared from shopping
        assert any(f["standardName"] == "排骨" and f["zone"] == "冷冻" for f in rdata["fridgeItems"])
        assert not any(f["standardName"] == "厨房纸" for f in rdata["fridgeItems"])
        assert not any(s["id"] in ("sh-buy-1", "sh-buy-paper") for s in rdata["shoppingItems"])

        assert boot["inviteToken"] == "inv-test-theo"


def test_invite_zero_trust_isolation_and_guest_ordering(tmp_path: Path):
    with make_client(tmp_path, invite_token="inv-secret-room", seed_demo=True) as client:
        headers, _ = bootstrap_owner(client)

        # Invalid token rejected
        bad = client.get("/api/invite?token=wrong-token")
        assert bad.status_code == 200
        assert bad.json()["ok"] is False

        # Valid invite returns public kitchen data only, excludes drafts, ZERO planner/user leak
        inv = client.get("/api/invite?token=inv-secret-room")
        assert inv.status_code == 200
        body = inv.json()
        assert body["ok"] is True
        assert body["role"] == "friend"
        assert all(not r["isDraft"] for r in body["recipes"])
        assert not any(r["id"] == "demo-draft-ribs" for r in body["recipes"])

        # Strict zero-trust assertion: no planner or user keys anywhere in payload
        raw_keys = set(body.keys())
        forbidden = {"plannerLists", "plannerTasks", "plannerHabits", "plannerInitialized", "users", "user", "apiTokens"}
        assert raw_keys.isdisjoint(forbidden)

        # Guest orders a new dish, another guest seconds it, then first guest toggles off
        order1 = client.post(
            "/api/invite/orders",
            json={
                "inviteToken": "inv-secret-room",
                "eventId": "evt-demo-weekend",
                "op": "orderOrSecond",
                "recipeId": "demo-steamed-bass",
                "orderedBy": "小红",
            },
        )
        assert order1.status_code == 200
        assert order1.json()["ok"] is True
        dish = next(d for d in order1.json()["event"]["orderedDishes"] if d["recipeId"] == "demo-steamed-bass")
        assert dish["orderedBy"] == "小红"

        order2 = client.post(
            "/api/invite/orders",
            json={
                "inviteToken": "inv-secret-room",
                "eventId": "evt-demo-weekend",
                "op": "orderOrSecond",
                "recipeId": "demo-steamed-bass",
                "orderedBy": "大壮",
            },
        )
        dish2 = next(d for d in order2.json()["event"]["orderedDishes"] if d["recipeId"] == "demo-steamed-bass")
        assert dish2["orderedBy"] == "小红、大壮"

        # Update note & portions
        note_res = client.post(
            "/api/invite/orders",
            json={
                "inviteToken": "inv-secret-room",
                "eventId": "evt-demo-weekend",
                "op": "updateNote",
                "recipeId": "demo-steamed-bass",
                "note": "多放葱丝",
                "portions": 2,
            },
        )
        dish3 = next(d for d in note_res.json()["event"]["orderedDishes"] if d["recipeId"] == "demo-steamed-bass")
        assert dish3["note"] == "多放葱丝"
        assert dish3["portions"] == 2

        # Guest submits taboo
        taboo_res = client.post(
            "/api/invite/taboos",
            json={"inviteToken": "inv-secret-room", "eventId": "evt-demo-weekend", "tabooRule": "小红：不吃折耳根"},
        )
        assert taboo_res.status_code == 200
        assert "小红：不吃折耳根" in taboo_res.json()["friendTaboos"]

        # Owner locks event -> guest can no longer modify menu
        cur_evt = next(e for e in client.get("/api/events", headers=headers).json()["events"] if e["id"] == "evt-demo-weekend")
        cur_evt["status"] = "locked"
        client.put("/api/events/evt-demo-weekend", headers=headers, json=cur_evt)

        locked_attempt = client.post(
            "/api/invite/orders",
            json={
                "inviteToken": "inv-secret-room",
                "eventId": "evt-demo-weekend",
                "op": "orderOrSecond",
                "recipeId": "demo-garlic-shrimp",
                "orderedBy": "小红",
            },
        )
        assert locked_attempt.status_code == 200
        assert locked_attempt.json()["ok"] is False
        assert "截单" in locked_attempt.json()["message"]


def test_space_clear_and_restore_demo_preserves_custom_data(tmp_path: Path):
    with make_client(tmp_path, seed_demo=True) as client:
        headers, boot = bootstrap_owner(client, "chef", "chef1234")
        assert len(boot["recipes"]) == 5
        assert len(boot["plannerTasks"]) == 5
        assert len(boot["plannerHabits"]) == 3
        assert any(e["id"] == "evt-demo-weekend" for e in boot["events"])

        # Add user-created task (in demo list "life") and user-created recipe
        res_task = client.put(
            "/api/planner/tasks/custom-task-1",
            headers=headers,
            json={"title": "我的真实任务", "list": "life", "pri": 2},
        )
        assert res_task.status_code == 200
        res_rec = client.put(
            "/api/recipes/custom-rec-1",
            headers=headers,
            json={
                "title": "我的私房红烧肉",
                "isPublicDemo": False,
                "tags": ["🐷 猪肉"],
                "ingredientBowls": [{"id": "b1", "name": "主料", "items": ["五花肉 500g"]}],
                "steps": [{"stepNo": 1, "text": "小火慢炖 40 分钟"}],
            },
        )
        assert res_rec.status_code == 200

        # Clear all demo data -> demo records gone, user records & used list "life" preserved
        clr = client.post("/api/space/demo/clear", headers=headers, json={"scope": "all"})
        assert clr.status_code == 200
        cleared = clr.json()
        assert [t["id"] for t in cleared["plannerTasks"]] == ["custom-task-1"]
        assert cleared["plannerHabits"] == []
        # "life" is kept because custom-task-1 uses it; unused demo lists ("proj", "work", "fit") are removed
        assert [l["id"] for l in cleared["plannerLists"]] == ["life"]
        assert [r["id"] for r in cleared["recipes"]] == ["custom-rec-1"]
        assert cleared["events"] == []
        assert cleared["fridgeItems"] == []
        assert cleared["shoppingItems"] == []
        assert "阿明：不吃香菜" not in cleared["friendTaboos"]

        # Re-login does NOT resurrect cleared demo items
        relogin = client.post("/api/auth/login", json={"username": "chef", "password": "chef1234"})
        assert relogin.status_code == 200
        assert [t["id"] for t in relogin.json()["plannerTasks"]] == ["custom-task-1"]
        assert [r["id"] for r in relogin.json()["recipes"]] == ["custom-rec-1"]

        # Restore all demo data -> canonical demo items return, custom items remain intact
        restored_res = client.post("/api/space/demo/restore", headers=headers, json={"scope": "all"})
        assert restored_res.status_code == 200
        restored = restored_res.json()
        task_ids = {t["id"] for t in restored["plannerTasks"]}
        recipe_ids = {r["id"] for r in restored["recipes"]}
        assert "custom-task-1" in task_ids
        assert "t-demo-prep" in task_ids
        assert len(restored["plannerHabits"]) == 3
        assert "custom-rec-1" in recipe_ids
        assert "demo-zhuhou-brisket" in recipe_ids
        assert any(e["id"] == "evt-demo-weekend" for e in restored["events"])
        assert len(restored["fridgeItems"]) == 4
        assert len(restored["shoppingItems"]) == 3
        assert "阿明：不吃香菜" in restored["friendTaboos"]
        prep_task = next(t for t in restored["plannerTasks"] if t["id"] == "t-demo-prep")
        assert prep_task["linkedEventId"] == "evt-demo-weekend"
