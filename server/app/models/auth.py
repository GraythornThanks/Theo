from sqlmodel import Field, SQLModel


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: str = Field(primary_key=True)
    username: str = Field(unique=True, index=True)
    role: str = Field(default="owner")  # Only the designated owner can authenticate.
    password_salt: str
    password_hash: str
    planner_initialized: bool = Field(default=False)
    created_at: str
    updated_at: str


class UserSession(SQLModel, table=True):
    __tablename__ = "sessions"

    id: str = Field(primary_key=True)
    user_id: str = Field(foreign_key="users.id", index=True)
    token_hash: str = Field(unique=True, index=True)
    device_label: str = Field(default="")
    created_at: str
    last_seen_at: str
    expires_at: str


class ApiToken(SQLModel, table=True):
    __tablename__ = "api_tokens"

    id: str = Field(primary_key=True)
    user_id: str = Field(foreign_key="users.id", index=True)
    username: str
    name: str
    token_prefix: str
    token_hash: str = Field(unique=True, index=True)
    created_at: str
    last_used_at: str | None = Field(default=None)
    expires_at: str | None = Field(default=None)
    revoked_at: str | None = Field(default=None)
