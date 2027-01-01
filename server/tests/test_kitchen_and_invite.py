from __future__ import annotations

from pathlib import Path

from sqlmodel import Session

from app.models import MealEventRecord
from tests.conftest import bootstrap_owner, make_client


def test_private_recipe_idea_survives_draft_and_never_leaks_references(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        path = "/api/recipes/new-dish"
        idea = {"group": "learn", "position": -1.25, "started": False, "source": "老饭骨",
                "url": "https://example.org/recipe", "image": "/api/media/" + "a" * 64 + ".jpg"}
        body = {"title": "脆皮烧肉", "idea": idea, "note": "试试先烫皮", "showOnMenu": True}
        result = client.put(path, headers=owner, json=body).json()["recipe"]
        assert result["isDraft"] and result["idea"] == idea
        client.put("/api/events/dinner", headers=owner, json={"title": "晚餐"}).raise_for_status()
        invite = client.post("/api/events/dinner/invite", headers=owner).json()["inviteToken"]

        def menu():
            return client.get("/api/invite?eventId=dinner", headers={"X-Invite-Token": invite}).json()["recipes"]

        assert menu() == []
        assert client.post("/api/invite/orders", json={
            "eventId": "dinner", "inviteToken": invite, "recipeId": "new-dish", "orderedBy": "朋友",
        }).status_code == 400
        for bad in [{"group": "other"}, {"url": "javascript:alert(1)"}, {"image": "https://example.org/x"}]:
            assert client.put(path, headers=owner, json={**body, "idea": {**idea, **bad}}).status_code == 422
        idea.update(group="record", started=True)
        draft = {**body, "id": "new-dish", "isDraft": True, "steps": [{"stepNo": 1, "text": "烤肉"}]}
        client.post("/api/recipes/bulk", headers=owner, json={"mode": "upsert", "recipes": [draft]}).raise_for_status()
        assert menu() == []
        assert client.get("/api/space/snapshot", headers=owner).json()["recipes"][0]["idea"] == idea
        # A client unaware of the new fields can finish this same recipe.
        draft.pop("idea")
        client.put(path, headers=owner, json={**draft, "isDraft": False}).raise_for_status()
        saved = client.get("/api/recipes", headers=owner).json()["recipes"]
        assert len(saved) == 1 and saved[0]["idea"] == idea and not saved[0]["isDraft"]
        assert len(menu()) == 1 and menu()[0]["coverImage"] is None
        assert "idea" not in menu()[0] and "note" not in menu()[0]
        assert client.get(idea["image"] + "?eventId=dinner", headers={"X-Invite-Token": invite}).status_code == 404


def test_guest_menu_visibility_controls_recipes_tags_and_orders(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        sauce = {"id": "sauce", "title": "自制烧烤料", "tags": ["🥫 酱料"]}
        dish = {"id": "dish", "title": "清炖牛肋条配东北苏子酱", "tags": ["🐮 牛"]}
        recipes = [
            sauce, dish,
            {"id": "mixed", "title": "酱烧猪蹄", "tags": ["酱料", "猪"]},
            {"id": "untagged", "title": "蒜蓉辣椒酱"},
            {"id": "draft", "title": "草稿", "isDraft": True, "showOnMenu": True},
            {"id": "hidden", "title": "留给自己", "tags": ["隐藏分类"], "showOnMenu": False},
        ]
        client.post("/api/recipes/bulk", headers=owner, json={"recipes": recipes}).raise_for_status()
        client.put("/api/events/party", headers=owner, json={
            "title": "聚餐", "orderedDishes": [{"recipeId": "sauce"}, {"recipeId": "hidden"}],
        }).raise_for_status()
        token = client.post("/api/events/party/invite", headers=owner).json()["inviteToken"]

        def menu():
            return client.get("/api/invite?eventId=party", headers={"X-Invite-Token": token}).json()

        def order(key):
            return client.post("/api/invite/orders", json={
                "eventId": "party", "inviteToken": token, "recipeId": key, "orderedBy": "好友",
            })

        guest = menu()
        assert {r["id"] for r in guest["recipes"]} == {"dish", "mixed"}
        assert set(guest["tags"]) == {"🐮 牛", "酱料", "猪"}
        assert guest["event"]["orderedDishes"] == []
        for key in ("sauce", "untagged", "draft", "hidden"):
            assert order(key).status_code == 400
        assert [d["recipeId"] for d in order("dish").json()["event"]["orderedDishes"]] == ["dish"]

        # A setting also applies to existing links, including orders placed before the change.
        client.put("/api/recipes/sauce", headers=owner, json={**sauce, "showOnMenu": True}).raise_for_status()
        client.put("/api/recipes/dish", headers=owner, json={**dish, "showOnMenu": False}).raise_for_status()
        assert order("dish").status_code == 400
        assert [d["recipeId"] for d in order("sauce").json()["event"]["orderedDishes"]] == ["sauce"]
        assert {r["id"] for r in menu()["recipes"]} == {"sauce", "mixed"}
        snapshot = client.get("/api/space/snapshot", headers=owner).json()
        assert len(snapshot["recipes"]) == len(recipes)
        assert len(snapshot["events"][0]["orderedDishes"]) == 3
        assert next(r for r in snapshot["recipes"] if r["id"] == "dish")["showOnMenu"] is False

        # Old clients omit the setting, while explicit null returns to automatic mode.
        client.post("/api/recipes/bulk", headers=owner, json={
            "mode": "upsert", "recipes": [sauce, dish],
        }).raise_for_status()
        assert {r["id"] for r in menu()["recipes"]} == {"sauce", "mixed"}
        client.put("/api/recipes/sauce", headers=owner, json={**sauce, "showOnMenu": None}).raise_for_status()
        assert {r["id"] for r in menu()["recipes"]} == {"mixed"}
        client.put("/api/recipes/sauce", headers=owner, json={**sauce, "tags": ["酱料", "素"]}).raise_for_status()
        assert {r["id"] for r in menu()["recipes"]} == {"sauce", "mixed"}
        assert client.put("/api/recipes/dish", headers=owner, json={**dish, "showOnMenu": "false"}).status_code == 422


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
        client.put("/api/events/party", headers=headers, json={"title": "聚餐"})
        token = client.post("/api/events/party/invite", headers=headers).json()["inviteToken"]
        invite = client.get("/api/invite?eventId=party", headers={"X-Invite-Token": token}).json()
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
        assert evt.json()["event"]["orderedDishes"][0]["orderedBy"] == "李娃"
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

        assert "inviteToken" not in boot


def test_put_away_selected_items_persists_unique_staples(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        path = "/api/kitchen/shopping/put-away"
        items = [
            {"id": "oil", "standardName": "木姜子油"},
            {"id": "soy", "standardName": "生抽", "checked": True},
            {"id": "egg", "standardName": "鸡蛋", "checked": True},
            {"id": "paper", "standardName": "厨房纸", "checked": True, "nonStockable": True},
            {"id": "salt", "standardName": "食盐", "isStaple": True},
        ]
        client.patch("/api/kitchen/settings", headers=owner, json={"pantryStaples": ["生抽"]}).raise_for_status()
        client.post("/api/kitchen/shopping/bulk", headers=owner, json={"items": items}).raise_for_status()
        empty = {"destination": "pantry", "itemIds": []}
        assert client.post(path, headers=owner, json=empty).status_code == 422
        request = {"destination": "pantry", "itemIds": ["oil", "soy", "paper", "salt"]}
        result = client.post(path, headers=owner, json=request).json()
        assert set(result["stockedIds"]) == {"oil", "soy"}
        assert client.post(path, headers=owner, json=request).json()["stockedIds"] == []
        snapshot = client.get("/api/space/snapshot", headers=owner).json()
        assert snapshot["pantryStaples"] == ["生抽", "木姜子油"]
        assert snapshot["fridgeItems"] == []
        assert {i["id"]: i["checked"] for i in snapshot["shoppingItems"]} == {
            "paper": True, "egg": True, "salt": False,
        }


def test_pantry_can_specify_the_starch_bought_without_relabeling_other_items(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        client.patch("/api/kitchen/settings", headers=owner, json={"pantryStaples": []}).raise_for_status()
        client.post("/api/kitchen/shopping/bulk", headers=owner, json={"items": [
            {"id": "generic", "standardName": "淀粉"},
            {"id": "corn", "standardName": "玉米淀粉"},
            {"id": "salt", "standardName": "盐"},
            {"id": "potato", "standardName": "土豆淀粉"},
            {"id": "sweet", "standardName": "红薯淀粉"},
            {"id": "manual", "standardName": "玉米淀粉", "isManual": True},
        ]}).raise_for_status()
        path = "/api/kitchen/shopping/put-away"
        body = {"destination": "pantry", "itemIds": ["generic", "corn", "salt"]}
        assert client.post(path, headers=owner, json={**body, "starchType": "面粉"}).status_code == 422
        client.post(path, headers=owner, json={**body, "starchType": "土豆淀粉"}).raise_for_status()
        snapshot = client.get("/api/space/snapshot", headers=owner).json()
        assert set(snapshot["pantryStaples"]) == {"玉米淀粉", "土豆淀粉", "盐"}
        assert {i["id"] for i in snapshot["shoppingItems"] if i["isStaple"]} == {"potato"}
        client.put("/api/kitchen/shopping/next", headers=owner, json={"standardName": "淀粉"}).raise_for_status()
        for shelf, expected in [(["红薯淀粉"], {"sweet", "next"}), (["面粉", "淀粉面粉"], set())]:
            client.patch("/api/kitchen/settings", headers=owner, json={"pantryStaples": shelf}).raise_for_status()
            rows = client.get("/api/kitchen/shopping", headers=owner).json()["shoppingItems"]
            assert {i["id"] for i in rows if i["isStaple"]} == expected


def test_put_away_fridge_merges_amounts_and_preserves_expiry_on_retry(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        path = "/api/kitchen/shopping/put-away"
        client.put("/api/kitchen/fridge/beef", headers=owner, json={
            "standardName": "牛腩", "note": "200g",  # Older clients stored only a note.
            "urgent": True, "expireDate": "2027-01-15", "zone": "冷藏",
        }).raise_for_status()
        client.post("/api/kitchen/shopping/bulk", headers=owner, json={"items": [
            {"id": "beef1", "standardName": "牛腩", "totalAmount": 300, "unit": "g", "displayAmount": "300g"},
            {"id": "egg1", "standardName": "鸡蛋", "totalAmount": 6, "unit": "个", "displayAmount": "6个"},
        ]}).raise_for_status()
        request = {
            "destination": "fridge", "itemIds": ["beef1", "egg1"],
            "fridgeIds": {"鸡蛋": "egg"}, "zoneOverrides": {"牛腩": "冷冻", "鸡蛋": "冷藏"},
        }
        assert client.post(path, headers=owner, json=request).json()["restockedCount"] == 2
        result = client.post(path, headers=owner, json=request).json()
        assert result["stockedIds"] == [] and result["shoppingItems"] == []
        stock = {item["id"]: item for item in result["fridgeItems"]}
        assert set(stock) == {"beef", "egg"}
        assert stock["egg"]["quantity"] == 6 and stock["egg"]["unit"] == "个"
        beef = stock["beef"]
        assert beef["zone"] == "冷冻" and beef["quantity"] == 500 and beef["note"] == "500g"
        assert beef["urgent"] and beef["expireDate"] == "2027-01-15"

        client.put("/api/kitchen/shopping/beef2", headers=owner, json={
            "standardName": "牛腩", "totalAmount": 1, "unit": "盒", "displayAmount": "1盒",
        }).raise_for_status()
        data = client.post(path, headers=owner, json={"destination": "fridge", "itemIds": ["beef2"]}).json()
        beef = next(item for item in data["fridgeItems"] if item["id"] == "beef")
        assert beef["note"] == "500g + 1盒" and beef["zone"] == "冷冻" and beef["quantity"] is None


def test_only_explicitly_shared_gathering_is_visible(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        for path in [
            "/api/space/snapshot", "/api/recipes", "/api/events", "/api/kitchen/settings",
            "/api/kitchen/shopping", "/api/kitchen/fridge", "/api/auth/tokens",
            "/api/planner/tasks", "/api/planner/habits", "/api/planner/lists",
        ]:
            assert client.get(path).status_code == 401, path

        def read(event_id, token):
            return client.get("/api/invite", params={"eventId": event_id}, headers={"X-Invite-Token": token})

        assert read("", "old").status_code == 404
        assert client.post("/api/invite/orders", json={
            "eventId": "one", "inviteToken": "old", "orderedBy": "小红", "recipeId": "fish",
        }).status_code == 404
        assert client.get("/api/events", headers=owner).json()["events"] == []
        for name in ["one", "two", "daily"]:
            response = client.put("/api/events/" + name, headers=owner, json={
                "title": name, "eventType": "daily" if name == "daily" else "gathering",
                "orderedDishes": [
                    {"recipeId": "fish", "orderedBy": "主理人", "note": "private"},
                    {"recipeId": "draft", "orderedBy": "主理人"},
                ],
            })
            assert not response.json()["event"]["inviteActive"]
        client.put("/api/events/active", headers=owner, json={"activeEventId": "two"})
        assert client.post("/api/events/daily/invite", headers=owner).status_code == 409
        assert client.post("/api/events/one/invite").status_code == 401
        assert client.delete("/api/events/one/invite").status_code == 401
        assert read("one", "old").status_code == 404
        for recipe_id in ["fish", "draft"]:
            client.put("/api/recipes/" + recipe_id, headers=owner, json={
                "title": recipe_id, "isDraft": recipe_id == "draft", "spiceLevel": 2,
                "steps": [{"text": "private"}], "note": "private", "tags": [recipe_id],
                "ingredients": [{"standardName": "鱼", "amount": 200, "unit": "g"}],
            })
        client.patch("/api/kitchen/settings", headers=owner, json={"friendTaboos": ["private"]})
        token = client.post("/api/events/one/invite", headers=owner).json()["inviteToken"]
        assert client.post("/api/events/one/invite", headers=owner).json()["inviteToken"] == token
        assert read("two", token).status_code == 404
        second = client.post("/api/events/two/invite", headers=owner).json()["inviteToken"]
        assert token != second
        for event_id, key in [("", token), ("one", ""), ("one", second), ("two", token), ("bad", token)]:
            failed = read(event_id, key)
            assert failed.status_code == 404
            assert set(failed.json()) == {"ok", "message"}
        assert client.get("/api/invite?eventId=one", headers=owner).status_code == 404
        guest = read("one", token).json()
        assert set(guest) == {"ok", "event", "recipes", "tags"}
        assert guest["event"]["id"] == "one"
        assert set(guest["event"]) == {"id", "title", "mealSlot", "mealDate", "orderedDishes", "status"}
        assert guest["event"]["orderedDishes"] == [
            {"recipeId": "fish", "orderedBy": "李娃", "portions": 1}
        ]
        assert guest["tags"] == ["fish"]
        assert guest["recipes"] == [{
            "id": "fish", "title": "fish", "spiceLevel": 2, "coverImage": None,
            "tags": ["fish"], "ingredientNames": ["鱼"],
        }]
        assert token not in client.get("/api/space/snapshot", headers=owner).text
        assert client.get("/api/events", headers={"Authorization": "Bearer " + token}).status_code == 401


def test_legacy_orderers_survive_offline_edits_and_guest_seconds(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        url = "/api/events/dinner"
        client.put(url, headers=owner, json={"title": "晚餐"}).raise_for_status()
        client.put("/api/recipes/soup", headers=owner, json={"title": "汤"}).raise_for_status()
        token = client.post(url + "/invite", headers=owner).json()["inviteToken"]
        old = {"recipeId": "soup", "orderedBy": "主理人、小林、李娃", "note": "少盐"}
        with Session(client.app.state.engine) as db:
            event = db.get(MealEventRecord, "dinner")
            event.ordered_dishes = [old]
            db.commit()

        snapshot = client.get("/api/space/snapshot", headers=owner).json()
        assert snapshot["events"][0]["orderedDishes"] == [{**old, "orderedBy": "李娃、小林"}]
        menu = client.get("/api/invite?eventId=dinner", headers={"X-Invite-Token": token}).json()
        assert menu["event"]["orderedDishes"][0]["orderedBy"] == "李娃、小林"
        edit = {"ifCurrent": {"orderedDishes": [old]}, "orderedDishes": [{**old, "portions": 2}]}
        client.put(url, headers=owner, json=edit).raise_for_status()
        guest = {"eventId": "dinner", "inviteToken": token, "recipeId": "soup", "orderedBy": "阿明"}
        menu = client.post("/api/invite/orders", json=guest).json()
        assert menu["event"]["orderedDishes"][0]["orderedBy"] == "李娃、小林、阿明"
        edit["ifCurrent"]["orderedDishes"] = edit["orderedDishes"]
        assert client.put(url, headers=owner, json=edit).status_code == 409
        menu = client.post("/api/invite/orders", json=guest).json()
        assert menu["event"]["orderedDishes"] == [{"recipeId": "soup", "portions": 2, "orderedBy": "李娃、小林"}]


def test_invite_guest_actions_are_scoped_and_revocable(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        client.put("/api/events/party", headers=owner, json={"title": "聚餐"})
        client.put("/api/recipes/veg", headers=owner, json={"title": "蔬菜"})
        client.put("/api/recipes/draft", headers=owner, json={"title": "草稿", "isDraft": True})
        url = "/api/events/party/invite"
        token = client.post(url, headers=owner).json()["inviteToken"]

        def enter():
            return client.get("/api/invite?eventId=party", headers={"X-Invite-Token": token})

        def order(**overrides):
            return client.post("/api/invite/orders", json={
                "eventId": "party", "inviteToken": token, "recipeId": "veg", "orderedBy": "小红",
                **overrides,
            })

        def report(event="party"):
            return client.post("/api/invite/taboos", json={
                "eventId": event, "inviteToken": token, "tabooRule": "小红：不吃葱",
            })

        assert order(eventId="other").status_code == report("other").status_code == 404
        assert order(recipeId="draft").status_code == order(recipeId="missing").status_code == 400
        assert order(orderedBy="主理人").status_code == 400
        assert order(orderedBy="李娃").status_code == 400
        assert order(op="removeDish").status_code == order(op="updateNote").status_code == 422
        assert order(portions=9).status_code == 422
        assert order().json()["event"]["orderedDishes"][0]["orderedBy"] == "小红"
        assert order(orderedBy="大壮").json()["event"]["orderedDishes"][0]["orderedBy"] == "小红、大壮"
        assert order().json()["event"]["orderedDishes"][0]["orderedBy"] == "大壮"
        assert report().json() == {"ok": True}
        assert "不吃葱" not in enter().text
        snapshot = client.get("/api/space/snapshot", headers=owner).json()
        assert snapshot["friendTaboos"] == []
        event = snapshot["events"][0]
        assert event["guestTaboos"] == ["小红：不吃葱"]
        assert event["inviteActive"] is True

        def status(value):
            return client.patch("/api/events/party/status", headers=owner, json={"status": value})

        assert client.patch("/api/events/party/status", json={"status": "locked"}).status_code == 401
        locked = status("locked")
        assert locked.status_code == 200
        assert locked.json()["event"]["orderedDishes"] == event["orderedDishes"]
        assert enter().json()["event"]["status"] == "locked"
        assert order().status_code == report().status_code == 409
        assert client.post(url, headers=owner).status_code == 409
        status("open")
        assert client.delete(url, headers=owner).status_code == 200
        assert enter().status_code == order().status_code == report().status_code == 404
        replacement = client.post(url, headers=owner).json()["inviteToken"]
        assert replacement != token and enter().status_code == 404
        token = replacement
        assert enter().status_code == 200
        status("done")
        assert enter().status_code == 404
        status("open")
        assert enter().status_code == 404
        token = client.post(url, headers=owner).json()["inviteToken"]
        client.delete("/api/events/party", headers=owner)
        assert enter().status_code == order().status_code == 404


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
