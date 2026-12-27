from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel


class Note(SQLModel, table=True):
    __tablename__ = "notes"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    id: str = Field(primary_key=True)
    text: str
    images: list[str] = Field(sa_column=Column(JSON, nullable=False))
    tags: list[str] = Field(sa_column=Column(JSON, nullable=False))
    pinned: bool
    item: dict | None = Field(default=None, sa_column=Column(JSON))
    created_at: str
    updated_at: str
    version: str
