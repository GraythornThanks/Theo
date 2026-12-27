from __future__ import annotations

from datetime import date
from typing import Annotated, Any, Dict, List, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


def _empty_str_list() -> List[str]:
    return []


class ChecklistItemPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = ""
    text: str = ""
    done: bool = False


class TaskListPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = ""
    name: str = ""
    emoji: str = "📋"
    pastel: str = "ice"
    sections: list[str] = Field(default_factory=list)
    sortOrder: int | None = None


class SaveListsRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    lists: list[TaskListPayload] = Field(default_factory=list)


class TaskPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    kind: Literal["todo", "event"] = "todo"
    anniversary: Literal["solar", "lunar"] | None = None
    anniversaryKind: Literal["anniversary", "birthday"] | None = None
    reminderDays: List[Literal[0, 1, 7]] | None = None
    id: str | None = None
    title: str = ""
    list: str | None = None
    listId: str | None = None
    section: str | None = None
    date: str | None = None
    startDate: str | None = None
    endDate: str | None = None
    time: str | None = None
    startTime: str | None = None
    dur: int | None = None
    durationMin: int | None = None
    pri: int | None = None
    priority: int | None = None
    tags: List[str] = Field(default_factory=_empty_str_list)
    notes: str = ""
    items: List[Dict[str, Any]] | None = None
    subtasks: List[Dict[str, Any]] | None = None
    done: bool = False
    doneAt: str | None = None
    carryoverIgnored: bool | None = None
    linkedEventId: str | None = None
    created: str | None = None
    createdAt: str | None = None
    order: float | None = None
    sortOrder: float | None = None

    def resolved_list_id(self) -> str:
        val = (self.list if self.list is not None else self.listId) or "inbox"
        return val.strip() or "inbox"

    def resolved_start_date(self) -> str | None:
        val = self.date if self.date is not None else self.startDate
        return val.strip() if isinstance(val, str) and val.strip() else None

    def resolved_end_date(self) -> str | None:
        return self.endDate.strip() if isinstance(self.endDate, str) and self.endDate.strip() else None

    def resolved_start_time(self) -> str | None:
        val = self.time if self.time is not None else self.startTime
        return val.strip() if isinstance(val, str) and val.strip() else None

    def resolved_duration(self) -> int:
        val = self.dur if self.dur is not None else self.durationMin
        return int(val) if val is not None and val > 0 else 60

    def resolved_priority(self) -> int:
        val = self.pri if self.pri is not None else self.priority
        if val is None:
            return 0
        return max(0, min(3, int(val)))

    def resolved_subtasks(self) -> list[dict[str, Any]]:
        raw = self.items if self.items is not None else (self.subtasks or [])
        out: list[dict[str, Any]] = []
        for idx, item in enumerate(raw):
            if not isinstance(item, dict):
                continue
            out.append(
                {
                    "id": str(item.get("id") or f"sub-{idx + 1}"),
                    "text": str(item.get("text") or ""),
                    "done": bool(item.get("done", False)),
                }
            )
        return out

    def resolved_order(self) -> float:
        val = self.order if self.order is not None else self.sortOrder
        return float(val) if val is not None else 0.0


class TaskPatchRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    kind: Literal["todo", "event"] | None = None
    anniversary: Literal["solar", "lunar"] | None = None
    anniversaryKind: Literal["anniversary", "birthday"] | None = None
    reminderDays: List[Literal[0, 1, 7]] | None = None
    ifCurrent: dict[str, Any] | None = None
    title: str | None = None
    list: str | None = None
    listId: str | None = None
    section: str | None = None
    date: str | None = None
    startDate: str | None = None
    endDate: str | None = None
    time: str | None = None
    startTime: str | None = None
    dur: int | None = None
    durationMin: int | None = None
    pri: int | None = None
    priority: int | None = None
    tags: List[str] | None = None
    notes: str | None = None
    items: List[Dict[str, Any]] | None = None
    subtasks: List[Dict[str, Any]] | None = None
    done: bool | None = None
    doneAt: str | None = None
    carryoverIgnored: bool | None = None
    linkedEventId: str | None = None
    order: float | None = None
    sortOrder: float | None = None


class BulkTasksRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mode: Literal["upsert", "replace"] = "upsert"
    tasks: list[TaskPayload] = Field(default_factory=list)


class HabitDayRequest(BaseModel):
    operationId: str = Field(min_length=1, max_length=100)
    day: date
    action: Literal["increment", "clear", "fill", "undoFill", "set"]
    count: int | None = Field(default=None, strict=True, ge=0, le=2147483647)
    expectedCount: int | None = Field(default=None, strict=True, ge=0)

    @model_validator(mode="after")
    def validate_counts(self) -> HabitDayRequest:
        if self.action == "set" and (self.count is None or self.expectedCount is None):
            raise ValueError("修改次数需要提供当前次数和新次数")
        return self


HabitColor = Annotated[str, Field(pattern=r"^(lavender|cream|ice|blush|mint|#[0-9a-fA-F]{6})$")]


class HabitEditRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["edit"]
    operationId: str = Field(min_length=1, max_length=100)
    ifCurrent: dict[str, str | int]
    name: str | None = Field(default=None, min_length=1, max_length=16, pattern=r"\S")
    emoji: str | None = Field(default=None, min_length=1, max_length=4, pattern=r"\S")
    pastel: HabitColor | None = None
    target: int | None = Field(default=None, strict=True, ge=1, le=20)
    unit: str | None = Field(default=None, max_length=4)
    note: str | None = Field(default=None, max_length=40)

    def changes(self) -> dict[str, str | int]:
        return self.model_dump(exclude={"action", "operationId", "ifCurrent"}, exclude_none=True)

    @model_validator(mode="after")
    def validate_edit(self) -> HabitEditRequest:
        if not self.ifCurrent or self.ifCurrent.keys() != self.changes().keys():
            raise ValueError("请提供所修改习惯字段的原值")
        return self


class HabitPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str | None = None
    name: str = ""
    emoji: str = "✨"
    pastel: HabitColor = "mint"
    target: int = 1
    unit: str = ""
    note: str = ""
    log: dict[str, int] | None = None
    logs: dict[str, int] | None = None
    beforeFill: dict[str, int] = Field(default_factory=dict)
    restoreOf: str | None = None
    order: int | None = None
    sortOrder: int | None = None

    def resolved_logs(self) -> dict[str, int]:
        raw = self.log if self.log is not None else (self.logs or {})
        out: dict[str, int] = {}
        for k, v in raw.items():
            clean_k = str(k).strip()
            if not clean_k:
                continue
            try:
                iv = int(v)
            except (TypeError, ValueError):
                continue
            if iv > 0:
                out[clean_k] = iv
        return out

    def resolved_order(self) -> int:
        val = self.order if self.order is not None else self.sortOrder
        return int(val) if val is not None else 0


class BulkHabitsRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mode: Literal["upsert", "replace"] = "upsert"
    habits: list[HabitPayload] = Field(default_factory=list)
