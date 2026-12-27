from pathlib import Path

from tests.conftest import bootstrap_owner, make_client


def test_cursor_tracks_guest_writes_and_protects_orders(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        client.put("/api/recipes/beef", headers=owner, json={"title": "牛肉", "showOnMenu": True}).raise_for_status()
        event = client.put("/api/events/dinner", headers=owner, json={"title": "聚餐"}).json()["event"]
        invite = client.post("/api/events/dinner/invite", headers=owner).json()["inviteToken"]
        cursor = client.get("/api/space/snapshot", headers=owner).json()["revision"]
        check = f"/api/space/snapshot?since={cursor}"
        assert client.get(check, headers={"X-Invite-Token": invite}).status_code == 401
        for _ in range(2):
            assert client.get(check, headers=owner).json() == {"unchanged": True, "revision": cursor}

        client.post("/api/invite/orders", json={
            "eventId": "dinner", "inviteToken": invite, "recipeId": "beef", "orderedBy": "客人",
        }).raise_for_status()
        updated = client.get(check, headers=owner).json()
        assert updated["revision"] > cursor
        orders = updated["events"][0]["orderedDishes"]
        assert orders[0]["recipeId"] == "beef"
        stale = client.put("/api/events/dinner", headers=owner, json={
            **event, "title": "改名", "ifCurrent": {"orderedDishes": []},
        })
        assert stale.status_code == 409
        assert stale.json()["current"]["orderedDishes"] == orders
        assert client.get(check, headers=owner).json()["revision"] == updated["revision"]


def test_shopping_delta_is_atomic_retryable_and_undo_preserves_other_edits(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        base = "/api/kitchen/shopping"
        row = {"id": "beef", "standardName": "牛肉", "unit": "g", "totalAmount": 500, "displayAmount": "500g"}
        planned = {**row, "plan": {"eventId": "meal", "demand": "500g", "extra": "50g"},
                   "totalAmount": 550, "displayAmount": "550g"}
        eggs = {"id": "eggs", "standardName": "鸡蛋", "displayAmount": "2个"}
        client.put(f"{base}/beef", headers=owner, json=row).raise_for_status()

        def apply(*changes):
            return client.post(f"{base}/reconcile", headers=owner, json=[
                {"before": old, "after": new} for old, new in changes
            ])

        def snapshot():
            return client.get("/api/space/snapshot", headers=owner).json()

        apply((row, planned)).raise_for_status()
        first = snapshot()
        assert first["shoppingItems"][0]["plan"] == planned["plan"]
        apply((row, planned)).raise_for_status()
        assert snapshot()["revision"] == first["revision"]
        apply((planned, row)).raise_for_status()
        assert snapshot()["shoppingItems"][0]["plan"] is None
        apply((row, planned)).raise_for_status()
        client.put(f"{base}/beef", headers=owner, json={**planned, "checked": True}).raise_for_status()
        stale = apply((None, eggs), (planned, row))
        assert stale.status_code == 409
        assert stale.json()["code"] == "SHOPPING_CHANGED"
        current = snapshot()["shoppingItems"]
        assert len(current) == 1 and current[0]["checked"]
        apply((None, eggs)).raise_for_status()
        apply((eggs, None)).raise_for_status()
        assert snapshot()["shoppingItems"] == current


def test_guarded_edits_never_replace_a_newer_or_deleted_record(tmp_path: Path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        for route, field, name, value in [
            ("recipes", "recipe", "title", "牛肉"),
            ("kitchen/fridge", "item", "note", "2个"),
            ("kitchen/shopping", "item", "displayAmount", "300g"),
        ]:
            path = f"/api/{route}/test"
            data = {"standardName": "食材", name: value}
            old = client.put(path, headers=owner, json=data).json()[field]
            before = {"updatedAt": old["updatedAt"]} if field == "recipe" else {name: value}
            current = client.put(path, headers=owner, json={**data, name: "新版", "ifCurrent": before}).json()[field]
            stale = client.put(path, headers=owner, json={**data, "ifCurrent": before})
            assert stale.status_code == 409
            assert stale.json()["code"] == "EDIT_CONFLICT"
            assert stale.json()["current"] == current
            client.delete(path, headers=owner).raise_for_status()
            gone = client.put(path, headers=owner, json={**data, "ifCurrent": before})
            assert gone.status_code == 409 and gone.json()["current"] is None
