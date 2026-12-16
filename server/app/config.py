from __future__ import annotations

import os
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

SERVER_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = SERVER_ROOT.parent


def _default_db_file() -> Path:
    raw = os.getenv("THEO_DB_FILE") or os.getenv("DB_FILE") or ""
    if raw.strip():
        return Path(raw.strip()).expanduser().resolve()
    return (REPO_ROOT / "data" / "theo.db").resolve()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="THEO_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    host: str = Field(default="0.0.0.0")
    port: int = Field(default=3001)
    db_file: Path = Field(default_factory=_default_db_file)
    media_dir: Path | None = Field(default=None)

    # Zero hardcoded credentials: leave empty to trigger first-run owner bootstrap wizard
    admin_username: str = Field(default="", validation_alias="THEO_ADMIN_USER")
    admin_password: str = Field(default="", validation_alias="THEO_ADMIN_PASSWORD")
    invite_token: str = Field(default="")
    seed_demo: bool = Field(default=True)
    max_body_bytes: int = Field(default=10 * 1024 * 1024)
    max_media_bytes: int = Field(default=5 * 1024 * 1024)

    @property
    def resolved_db_file(self) -> Path:
        return Path(self.db_file).expanduser().resolve()

    @property
    def resolved_media_dir(self) -> Path:
        if self.media_dir is not None:
            return Path(self.media_dir).expanduser().resolve()
        return (self.resolved_db_file.parent / "media").resolve()

    @property
    def database_url(self) -> str:
        return f"sqlite:///{self.resolved_db_file.as_posix()}"
