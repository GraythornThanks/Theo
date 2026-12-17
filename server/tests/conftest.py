from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def make_client(
    tmp_path: Path,
    *,
    admin_username: str = "",
    admin_password: str = "",
    setup_key: str = "test-setup-key",
    seed_demo: bool = True,
) -> TestClient:
    db_file = tmp_path / "theo.db"
    media_dir = tmp_path / "media"
    settings = Settings(
        db_file=db_file,
        media_dir=media_dir,
        admin_username=admin_username,
        admin_password=admin_password,
        setup_key=setup_key,
        seed_demo=seed_demo,
    )
    app = create_app(settings)
    return TestClient(app)


def bootstrap_owner(
    client: TestClient,
    username: str = "theo_owner",
    password: str = "pass1234",
) -> tuple[dict[str, str], dict]:
    res = client.post(
        "/api/auth/bootstrap",
        json={"username": username, "password": password, "deviceLabel": "pytest", "setupKey": "test-setup-key"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    return {"Authorization": f"Bearer {body['token']}"}, body
