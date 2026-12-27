from typing import Any

from sqlalchemy import JSON, Column, ForeignKey, Index, PrimaryKeyConstraint, String
from sqlmodel import Field, SQLModel


class PlannerList(SQLModel, table=True):
    __tablename__ = "planner_lists"
    __table_args__ = (PrimaryKeyConstraint("user_id", "id"),)

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    id: str = Field(primary_key=True)
    name: str
    emoji: str = Field(default="📋")
    pastel: str = Field(default="ice")
    sections: list[str] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    sort_order: int = Field(default=0)
    updated_at: str


class PlannerTask(SQLModel, table=True):
    __tablename__ = "planner_tasks"
    __table_args__ = (
        PrimaryKeyConstraint("user_id", "id"),
        Index("ix_planner_tasks_user_done_date", "user_id", "done", "start_date"),
        Index("ix_planner_tasks_user_list", "user_id", "list_id"),
    )

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    id: str = Field(primary_key=True)
    list_id: str = Field(default="inbox")
    kind: str = Field(default="todo")
    anniversary: str | None = Field(default=None)
    anniversary_kind: str | None = Field(default=None)
    reminder_days: list[int] | None = Field(default=None, sa_column=Column(JSON(none_as_null=True)))
    section: str | None = Field(default=None)
    title: str
    notes: str = Field(default="")
    start_date: str | None = Field(default=None)
    end_date: str | None = Field(default=None)
    start_time: str | None = Field(default=None)
    duration_min: int = Field(default=60)
    priority: int = Field(default=0)
    done: bool = Field(default=False)
    done_at: str | None = Field(default=None)
    carryover_ignored: bool = Field(default=False)
    linked_event_id: str | None = Field(
        default=None,
        sa_column=Column(
            String,
            ForeignKey("meal_events.id", ondelete="SET NULL"),
            nullable=True,
            index=True,
        ),
    )
    tags: list[str] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    subtasks: list[dict[str, Any]] = Field(
        default_factory=list, sa_column=Column(JSON, nullable=False)
    )
    sort_order: float = Field(default=0.0)
    created_at: str
    updated_at: str


class PlannerHabit(SQLModel, table=True):
    __tablename__ = "planner_habits"
    __table_args__ = (PrimaryKeyConstraint("user_id", "id"),)

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    id: str = Field(primary_key=True)
    name: str
    emoji: str = Field(default="✨")
    pastel: str = Field(default="mint")
    target: int = Field(default=1)
    unit: str = Field(default="")
    note: str = Field(default="")
    logs: dict[str, int] = Field(default_factory=dict, sa_column=Column(JSON, nullable=False))
    before_fill: dict[str, int] | None = Field(default=None, sa_column=Column(JSON))
    sort_order: int = Field(default=0)
    updated_at: str


class PlannerHabitOperation(SQLModel, table=True):
    """Receipts survive deletion so an old client cannot recreate a deleted habit."""

    __tablename__ = "planner_habit_operations"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    habit_id: str = Field(primary_key=True)
    operation_id: str = Field(primary_key=True)
    is_delete: bool = False
