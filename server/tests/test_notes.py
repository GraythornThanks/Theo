from conftest import bootstrap_owner, make_client


def note(**changes):
    return {
        "id": "n1", "version": "edit1", "text": "记住原文\nhttps://example.org",
        "tags": ["厨房", "厨房"], "pinned": True,
        "createdAt": "2026-12-01T12:00:00Z", "updatedAt": "2026-12-02T13:00:00Z",
        **changes,
    }


def test_note_private_media_revision_and_edit_guard(tmp_path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, workspace = bootstrap_owner(client)
        assert workspace["notes"] == []
        path = "/api/notes/n1"
        assert client.put(path, json=note()).status_code == 401
        image = "data:image/png;base64,iVBORw0KGgo="
        body = note(images=[image])
        saved = client.put(path, json=body, headers=headers).json()["note"]
        assert saved["tags"] == ["厨房"]
        assert saved["text"] == body["text"]
        url = saved["images"][0]
        assert url.startswith("/api/media/")
        assert client.get(url).status_code != 200
        assert client.get(url, headers=headers).content == b"\x89PNG\r\n\x1a\n"
        snapshot = client.get("/api/space/snapshot", params={"since": workspace["revision"]}, headers=headers).json()
        assert snapshot["notes"] == [saved]
        assert client.put(path, json=body, headers=headers).json()["note"] == saved
        assert client.get("/api/space/snapshot", headers=headers).json()["revision"] == snapshot["revision"]
        base = {"version": "edit1"}
        edit = note(text="写完了", version="edit2", ifCurrent=base)
        assert client.put(path, json=edit, headers=headers).status_code == 200
        other = note(text="另一端", version="edit3", ifCurrent=base)
        conflict = client.put(path, json=other, headers=headers)
        assert conflict.status_code == 409
        assert conflict.json()["current"]["text"] == "写完了"
        assert client.request("DELETE", path, headers=headers, json={"ifCurrent": base}).status_code == 409
        delete = {"ifCurrent": {"version": "edit2"}}
        assert client.request("DELETE", path, headers=headers, json=delete).status_code == 200
        assert client.put(path, json=other, headers=headers).status_code == 409
        assert client.get("/api/space/snapshot", headers=headers).json()["notes"] == []


def test_invite_never_exposes_private_notes_or_idea_photos(tmp_path):
    with make_client(tmp_path, seed_demo=False) as client:
        owner, _ = bootstrap_owner(client)
        saved = client.put("/api/notes/n1", headers=owner, json=note(
            text="", images=["data:image/png;base64,iVBORw0KGgo="],
        )).json()["note"]
        photo = saved["images"][0]
        client.put("/api/recipes/idea", headers=owner, json={
            "title": "想学的汤", "isDraft": True, "idea": {"group": "learn", "image": photo},
        }).raise_for_status()
        client.put("/api/events/dinner", headers=owner, json={"title": "聚餐"}).raise_for_status()
        share = client.post("/api/events/dinner/invite", headers=owner).json()
        guest = {"X-Invite-Token": share["inviteToken"]}
        assert client.get(photo + "?eventId=dinner", headers=guest).status_code == 404
        assert client.get("/api/space/snapshot", headers=guest).status_code == 401
        assert client.put("/api/notes/n1", headers=guest, json=note()).status_code == 401
        assert client.request("DELETE", "/api/notes/n1", headers=guest, json={}).status_code == 401


def test_notes_backup_round_trip_and_validation(tmp_path):
    with make_client(tmp_path, seed_demo=False) as client:
        headers, _ = bootstrap_owner(client)
        path = "/api/notes/n1"
        for invalid in [note(text=" "), note(images=["file:///etc/test"]), note(images=["https://example.org/a.jpg"]),
                        note(images=["data:image/png;base64,bm90cG5n"]), note(id="other")]:
            assert client.put(path, headers=headers, json=invalid).status_code == 422
        item = dict(name="咖啡机", location="厨房", price="125.50", purchased="2026-02-22")
        body = note(item=item)
        backup = "/api/space/import"
        imported = client.post(backup, headers=headers, json={"notes": [body]}).json()
        assert imported["snapshot"]["notes"][0]["item"] == item
        old = client.post(backup, headers=headers, json={"recipes": []}).json()
        assert old["snapshot"]["notes"] == imported["snapshot"]["notes"]
        copy = note(text="相同 ID 不覆盖")
        kept = client.post(backup, headers=headers, json={"notes": [copy]}).json()
        assert kept["counts"]["kept"] == 1
        assert kept["snapshot"]["notes"] == old["snapshot"]["notes"]
        updated = client.post(backup, headers=headers, json={"notes": [copy], "updateExisting": True}).json()
        assert updated["snapshot"]["notes"][0]["text"] == copy["text"]
