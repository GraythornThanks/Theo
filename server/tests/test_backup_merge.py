from pathlib import Path

import pytest

from tests.conftest import bootstrap_owner, make_client


def test_import_merges_all_domains_against_live_data(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)

        def merge(**body):
            res = client.post("/api/space/import", json=body, headers=headers)
            res.raise_for_status()
            return res.json()

        initial = dict(
            planner={"lists": [{"id": "work", "name": "工作"}],
                     "tasks": [{"id": "today", "title": "买葱", "list": "work"}],
                     "habits": [{"id": "read", "name": "阅读", "log": {"2026-12-27": 4}}]},
            recipes=[{"id": "egg", "title": "鸡蛋羹", "note": "原版"}],
            events=[{"id": "e", "title": "家宴", "orderedDishes": [{"recipeId": "egg", "portions": 2}]}],
            fridgeItems=[{"id": "asparagus", "standardName": "芦笋", "quantity": 2}],
            shoppingItems=[{"id": "paper", "standardName": "厨房纸"}],
            pantryStaples=["红薯淀粉"], quickFridgePicks={"冷藏": ["芦笋"]},
            ingredientZoneMap={"干贝": "干货区"}, friendTaboos=["阿明：香菜"],
        )
        assert merge(**initial)["counts"] == {"added": 7, "kept": 0, "updated": 0}
        older = dict(
            planner={"tasks": [{"id": "today", "title": "旧标题"},
                               {"id": "older", "title": "旧任务", "linkedEventId": "old-event"}]},
            recipes=[{"id": "egg", "title": "鸡蛋羹", "note": "较早"},
                     {"id": "egg2", "title": "鸡蛋羹", "tags": ["蛋料理"]}],
            events=[{"id": "e", "title": "旧家宴"}, {"id": "old-event", "title": "春节"}],
            fridgeItems=[{"id": "egg-stock", "standardName": "鸡蛋"}],
            shoppingItems=[{"id": "starch", "standardName": "淀粉"}],
            pantryStaples=["盐"], quickFridgePicks={"冷藏": ["青豆"]},
            ingredientZoneMap={"干贝": "蔬果区", "火腿": "肉禽蛋"}, friendTaboos=["小王：虾"],
        )
        assert merge(**older)["counts"] == {"added": 5, "kept": 3, "updated": 0}
        assert merge(**older)["counts"] == {"added": 0, "kept": 8, "updated": 0}
        snap = client.get("/api/space/snapshot", headers=headers).json()

        def rows(name):
            return {x["id"]: x for x in snap[name]}

        assert "work" in rows("plannerLists") and "read" in rows("plannerHabits")
        assert rows("plannerTasks")["today"]["title"] == "买葱"
        assert rows("plannerTasks")["older"]["linkedEventId"] == "old-event"
        assert set(rows("recipes")) == {"egg", "egg2"} and rows("recipes")["egg"]["note"] == "原版"
        assert rows("events")["e"]["orderedDishes"][0]["portions"] == 2
        assert set(rows("fridgeItems")) == {"asparagus", "egg-stock"}
        assert set(rows("shoppingItems")) == {"paper", "starch"}
        assert rows("shoppingItems")["starch"]["isStaple"]
        assert {"盐", "红薯淀粉"} <= set(snap["pantryStaples"])
        assert {"青豆", "芦笋"} <= set(snap["quickFridgePicks"]["冷藏"])
        assert snap["ingredientZoneMap"] == {"火腿": "肉禽蛋", "干贝": "干货区"}
        assert snap["friendTaboos"] == ["阿明：香菜", "小王：虾"]
        assert "蛋料理" in snap["recipeTags"]
        updated = merge(updateExisting=True, planner={"tasks": [{"id": "today", "title": "改标题"}]})
        assert updated["counts"]["updated"] == 1
        snap = updated["snapshot"]
        assert rows("plannerTasks")["today"]["title"] == "改标题"
        assert "older" in rows("plannerTasks") and "read" in rows("plannerHabits")


def test_import_rejects_invalid_records_without_partial_writes(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        url = "/api/space/import"
        assert client.post(url, json={}).status_code == 401
        for tasks in [[{"id": "t", "kind": "event", "date": "broken"}],
                      [{"id": "same"}, {"id": "same"}], [{"title": "缺 ID"}]]:
            res = client.post(url, headers=headers, json={
                "recipes": [{"id": "r", "title": "不应保留"}],
                "friendTaboos": ["不应保留"], "planner": {"tasks": tasks},
            })
            assert res.status_code == 422
            snap = client.get("/api/space/snapshot", headers=headers).json()
            assert not snap["recipes"] and not snap["plannerTasks"] and not snap["friendTaboos"]


@pytest.mark.parametrize("scope", ["all", "kitchen"])
def test_demo_cleanup_keeps_references_in_custom_and_archived_meals(tmp_path: Path, scope: str):
    with make_client(tmp_path, seed_demo=True) as client:
        headers, initial = bootstrap_owner(client)
        recipes = [r for r in initial["recipes"] if not r["isDraft"]]
        for index, status in enumerate(["open", "locked", "done"]):
            dishes = [{"recipeId": recipes[index]["id"], "portions": index + 1, "note": "少盐"}]
            client.put(f"/api/events/custom-{index}", headers=headers, json={
                "status": status, "title": status, "orderedDishes": dishes,
            }).raise_for_status()
        rid = recipes[0]["id"]
        client.put(f"/api/recipes/{rid}", headers=headers,
                   json={**recipes[0], "title": "改过的菜谱"}).raise_for_status()
        before = client.get("/api/space/snapshot", headers=headers).json()
        for action in ["clear", "restore", "restore"]:
            res = client.post(f"/api/space/demo/{action}", headers=headers, json={"scope": scope})
            res.raise_for_status()
            snap = res.json()
            actual = {r["id"]: r["title"] for r in snap["recipes"]}
            assert actual[rid] == "改过的菜谱"
            assert len(actual) == (3 if action == "clear" else len(initial["recipes"]))
            assert all(r["id"] in actual for r in recipes[:3])
            def custom(data):
                return [e for e in data["events"] if e["id"].startswith("custom-")]
            assert len(custom(snap)) == 3
            assert custom(snap) == custom(before)


def test_kitchen_cleanup_respects_meal_links_and_restores_missing_sample_link(tmp_path: Path):
    with make_client(tmp_path, seed_demo=True) as client:
        headers, _ = bootstrap_owner(client)
        meal = "evt-demo-weekend"

        def action(name):
            res = client.post(f"/api/space/demo/{name}", headers=headers, json={"scope": "kitchen"})
            res.raise_for_status()
            snap = res.json()
            tasks = {t["id"]: t for t in snap["plannerTasks"]}
            return snap, tasks

        client.patch("/api/planner/tasks/t-demo-prep", headers=headers,
                     json={"title": "备餐时间有变化"}).raise_for_status()
        snap, tasks = action("clear")
        assert not snap["events"] and tasks["t-demo-prep"]["linkedEventId"] is None
        snap, tasks = action("restore")
        assert tasks["t-demo-prep"]["linkedEventId"] == meal
        assert tasks["t-demo-prep"]["title"] == "备餐时间有变化"

        client.put("/api/planner/tasks/custom", headers=headers,
                   json={"title": "再买一条鱼", "linkedEventId": meal}).raise_for_status()
        saved = snap["events"][0]
        snap, tasks = action("clear")
        assert tasks["custom"]["linkedEventId"] == meal
        assert snap["events"] == [saved]
        assert {r["id"] for r in snap["recipes"]} == {d["recipeId"] for d in saved["orderedDishes"]}
