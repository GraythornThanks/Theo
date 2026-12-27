from __future__ import annotations

from datetime import date, time

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlmodel import Session, delete, select

from ..deps import get_session, require_auth
from ..models import MealEventRecord, PlannerHabit, PlannerHabitOperation, PlannerList, PlannerTask, User
from ..schemas import (
    BulkHabitsRequest,
    BulkTasksRequest,
    HabitDayRequest,
    HabitEditRequest,
    HabitPayload,
    SaveListsRequest,
    TaskListPayload,
    TaskPatchRequest,
    TaskPayload,
)
from ..security import generate_id, iso_now
from ..seed import seed_planner_for_user
from ..services import (
    AuthContext,
    normalize_string_list,
    serialize_habit,
    serialize_list,
    serialize_task,
)

router = APIRouter(prefix="/api/planner", tags=["planner"])


def _sanitize_linked_event_id(session: Session, linked_event_id: str | None) -> str | None:
    if not linked_event_id:
        return None
    clean = linked_event_id.strip()
    if not clean:
        return None
    return clean if session.get(MealEventRecord, clean) is not None else None


def _normalize_task(
    task: PlannerTask,
    ignored: bool | None,
    previous_dates: tuple[str | None, str | None] = (None, None),
) -> None:
    # Older clients omit the flag. Keep it for unrelated edits, reset it on
    # rescheduling, and allow undo to restore a date range and its flag together.
    if task.kind == "event" or task.done or not task.start_date:
        task.carryover_ignored = False
    elif ignored is not None:
        task.carryover_ignored = ignored
    elif previous_dates != (task.start_date, task.end_date):
        task.carryover_ignored = False

    if task.kind != "event" or not task.anniversary:
        task.anniversary = None
        task.anniversary_kind = None
        task.reminder_days = None
    if task.kind != "event":
        return
    try:
        day = task.start_date or ""
        if date.fromisoformat(day).isoformat() != day:
            raise ValueError
        if task.start_time and time.fromisoformat(task.start_time).strftime("%H:%M") != task.start_time:
            raise ValueError
    except ValueError:
        raise HTTPException(status_code=422, detail="事件需要有效的日期和提醒时间") from None
    if task.anniversary:
        if not task.title.strip() or task.end_date:
            raise HTTPException(status_code=422, detail="纪念日需要名称和单个日期")
        if task.anniversary == "lunar" and not "1901-01-01" <= day <= "2100-12-31":
            raise HTTPException(status_code=422, detail="农历纪念日支持 1901 至 2100 年")
        task.anniversary_kind = task.anniversary_kind or "anniversary"
        if task.reminder_days == []:
            task.start_time = None
        # An older client can enable a same-day reminder with just a time.
        task.reminder_days = sorted(set(task.reminder_days or [0])) if task.start_time else None
    task.done = False
    task.done_at = None


def _upsert_task_record(session: Session, user_id: str, task_id: str, body: TaskPayload) -> PlannerTask:
    now = iso_now()
    existing = session.get(PlannerTask, (user_id, task_id))
    linked_id = _sanitize_linked_event_id(session, body.linkedEventId)
    start_date = body.resolved_start_date()
    end_date = body.resolved_end_date()
    if end_date and start_date and end_date < start_date:
        end_date = start_date

    if existing:
        previous_dates = (existing.start_date, existing.end_date)
        if "kind" in body.model_fields_set:
            existing.kind = body.kind
        if "anniversary" in body.model_fields_set:
            existing.anniversary = body.anniversary
        if "anniversaryKind" in body.model_fields_set:
            existing.anniversary_kind = body.anniversaryKind
        if "reminderDays" in body.model_fields_set:
            existing.reminder_days = body.reminderDays
        existing.title = body.title
        existing.list_id = body.resolved_list_id()
        existing.section = body.section
        existing.start_date = start_date
        existing.end_date = end_date
        existing.start_time = body.resolved_start_time()
        existing.duration_min = body.resolved_duration()
        existing.priority = body.resolved_priority()
        existing.tags = normalize_string_list(body.tags)
        existing.notes = body.notes
        existing.subtasks = body.resolved_subtasks()
        existing.done = bool(body.done)
        existing.done_at = body.doneAt if existing.done else None
        existing.linked_event_id = linked_id
        existing.sort_order = body.resolved_order()
        existing.updated_at = now
        _normalize_task(existing, body.carryoverIgnored, previous_dates)
        session.add(existing)
        return existing

    rec = PlannerTask(
        user_id=user_id,
        kind=body.kind,
        anniversary=body.anniversary,
        anniversary_kind=body.anniversaryKind,
        reminder_days=body.reminderDays,
        id=task_id,
        list_id=body.resolved_list_id(),
        section=body.section,
        title=body.title,
        notes=body.notes,
        start_date=start_date,
        end_date=end_date,
        start_time=body.resolved_start_time(),
        duration_min=body.resolved_duration(),
        priority=body.resolved_priority(),
        done=bool(body.done),
        done_at=body.doneAt if body.done else None,
        linked_event_id=linked_id,
        tags=normalize_string_list(body.tags),
        subtasks=body.resolved_subtasks(),
        sort_order=body.resolved_order(),
        created_at=(body.created or body.createdAt or now[:10]),
        updated_at=now,
    )
    _normalize_task(rec, body.carryoverIgnored)
    session.add(rec)
    return rec


def _upsert_habit_record(
    session: Session,
    user_id: str,
    habit_id: str,
    body: HabitPayload,
    fallback_order: int = 0,
) -> PlannerHabit:
    now = iso_now()
    existing = session.get(PlannerHabit, (user_id, habit_id))
    target = max(1, int(body.target or 1))
    order = body.resolved_order() if (body.order is not None or body.sortOrder is not None) else fallback_order
    logs = body.resolved_logs()
    before_fill = {
        day: value for day, value in body.beforeFill.items()
        if 0 < value < target and logs.get(day) == target
    }

    if existing:
        existing.name = body.name.strip() or existing.name
        existing.emoji = body.emoji or "✨"
        existing.pastel = body.pastel or "mint"
        existing.target = target
        existing.unit = body.unit or ""
        existing.note = body.note or ""
        existing.logs = dict(logs)
        existing.before_fill = before_fill
        existing.sort_order = order
        existing.updated_at = now
        session.add(existing)
        return existing

    rec = PlannerHabit(
        user_id=user_id,
        id=habit_id,
        name=body.name.strip() or "新习惯",
        emoji=body.emoji or "✨",
        pastel=body.pastel or "mint",
        target=target,
        unit=body.unit or "",
        note=body.note or "",
        logs=dict(logs),
        before_fill=before_fill,
        sort_order=order,
        updated_at=now,
    )
    session.add(rec)
    return rec


# ── Lists ──────────────────────────────────────────────────────────────────────


@router.get("/lists")
def get_lists(
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    rows = session.exec(
        select(PlannerList)
        .where(PlannerList.user_id == auth.user_id)
        .order_by(PlannerList.sort_order, PlannerList.id)
    ).all()
    return {"ok": True, "lists": [serialize_list(x) for x in rows]}


@router.put("/lists")
def save_lists(
    body: SaveListsRequest,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    now = iso_now()
    incoming_ids: set[str] = set()
    for idx, item in enumerate(body.lists):
        lid = item.id.strip() or generate_id("lst")
        if lid == "inbox":
            continue
        incoming_ids.add(lid)
        _upsert_list_record(session, auth.user_id, lid, item, idx)

    existing_all = session.exec(
        select(PlannerList).where(PlannerList.user_id == auth.user_id)
    ).all()
    removed_ids = [r.id for r in existing_all if r.id not in incoming_ids]
    for r in existing_all:
        if r.id not in incoming_ids:
            session.delete(r)

    if removed_ids:
        orphans = session.exec(
            select(PlannerTask).where(
                PlannerTask.user_id == auth.user_id,
                PlannerTask.list_id.in_(removed_ids),
            )
        ).all()
        for t in orphans:
            t.list_id = "inbox"
            t.section = None
            t.updated_at = now
            session.add(t)

    session.commit()
    rows = session.exec(
        select(PlannerList)
        .where(PlannerList.user_id == auth.user_id)
        .order_by(PlannerList.sort_order, PlannerList.id)
    ).all()
    return {"ok": True, "lists": [serialize_list(x) for x in rows]}


def _upsert_list_record(
    session: Session, user_id: str, lid: str, body: TaskListPayload, fallback_order: int | None = None,
) -> PlannerList:
    now = iso_now()
    existing = session.get(PlannerList, (user_id, lid))
    sections = normalize_string_list(body.sections)
    if existing:
        existing.name = body.name.strip() or existing.name
        existing.emoji = body.emoji or "📋"
        existing.pastel = body.pastel or "ice"
        existing.sections = sections
        if body.sortOrder is not None or fallback_order is not None:
            existing.sort_order = body.sortOrder if body.sortOrder is not None else fallback_order
        existing.updated_at = now
        session.add(existing)
        rec = existing
    else:
        rec = PlannerList(
            user_id=user_id,
            id=lid,
            name=body.name.strip() or "未命名清单",
            emoji=body.emoji or "📋",
            pastel=body.pastel or "ice",
            sections=sections,
            sort_order=body.sortOrder if body.sortOrder is not None else (fallback_order or 0),
            updated_at=now,
        )
        session.add(rec)

    return rec


@router.put("/lists/{list_id}")
def upsert_list(
    list_id: str,
    body: TaskListPayload,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    lid = list_id.strip()
    if not lid or lid == "inbox":
        return JSONResponse(status_code=400, content={"ok": False, "message": "无效的清单 ID"})

    rec = _upsert_list_record(session, auth.user_id, lid, body)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "list": serialize_list(rec)})


@router.delete("/lists/{list_id}")
def delete_list(
    list_id: str,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    lid = list_id.strip()
    now = iso_now()
    existing = session.get(PlannerList, (auth.user_id, lid))
    if existing:
        session.delete(existing)

    tasks = session.exec(
        select(PlannerTask).where(
            PlannerTask.user_id == auth.user_id,
            PlannerTask.list_id == lid,
        )
    ).all()
    for t in tasks:
        t.list_id = "inbox"
        t.section = None
        t.updated_at = now
        session.add(t)

    session.commit()
    return {"ok": True}


# ── Tasks ──────────────────────────────────────────────────────────────────────


@router.get("/tasks")
def get_tasks(
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    rows = session.exec(
        select(PlannerTask)
        .where(PlannerTask.user_id == auth.user_id)
        .order_by(PlannerTask.sort_order, PlannerTask.created_at)
    ).all()
    return {"ok": True, "tasks": [serialize_task(x) for x in rows]}


@router.put("/tasks/{task_id}")
def upsert_task(
    task_id: str,
    body: TaskPayload,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    tid = task_id.strip()
    if not tid:
        return JSONResponse(status_code=400, content={"ok": False, "message": "无效的任务 ID"})
    rec = _upsert_task_record(session, auth.user_id, tid, body)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "task": serialize_task(rec)})


@router.patch("/tasks/{task_id}")
def patch_task(
    task_id: str,
    body: TaskPatchRequest,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    # Check the kind and completion state in the same transaction as the write.
    session.execute(text("BEGIN IMMEDIATE"))
    rec = session.get(PlannerTask, (auth.user_id, task_id.strip()))
    if not rec:
        return JSONResponse(status_code=404, content={"ok": False, "message": "未找到该任务"})

    if body.ifCurrent is not None:
        current = serialize_task(rec)
        if any(k not in current or current[k] != v for k, v in body.ifCurrent.items()):
            return JSONResponse(status_code=409, content={
                "ok": False, "code": "TASK_CHANGED", "task": current,
                "message": "任务已变更，已保留最新内容",
            })

    previous_dates = (rec.start_date, rec.end_date)
    fields = body.model_fields_set
    if body.kind is not None:
        rec.kind = body.kind
    if "anniversary" in fields:
        rec.anniversary = body.anniversary
    if "anniversaryKind" in fields:
        rec.anniversary_kind = body.anniversaryKind
    if "reminderDays" in fields:
        rec.reminder_days = body.reminderDays
    if "title" in fields and body.title is not None:
        rec.title = body.title
    if "list" in fields or "listId" in fields:
        val = body.list if "list" in fields else body.listId
        rec.list_id = (val or "inbox").strip() or "inbox"
    if "section" in fields:
        rec.section = body.section
    if "date" in fields or "startDate" in fields:
        val = body.date if "date" in fields else body.startDate
        rec.start_date = val.strip() if isinstance(val, str) and val.strip() else None
    if "endDate" in fields:
        rec.end_date = body.endDate.strip() if isinstance(body.endDate, str) and body.endDate.strip() else None
    if "time" in fields or "startTime" in fields:
        val = body.time if "time" in fields else body.startTime
        rec.start_time = val.strip() if isinstance(val, str) and val.strip() else None
    if "dur" in fields or "durationMin" in fields:
        val = body.dur if "dur" in fields else body.durationMin
        if val is not None and val > 0:
            rec.duration_min = int(val)
    if "pri" in fields or "priority" in fields:
        val = body.pri if "pri" in fields else body.priority
        if val is not None:
            rec.priority = max(0, min(3, int(val)))
    if "tags" in fields and body.tags is not None:
        rec.tags = normalize_string_list(body.tags)
    if "notes" in fields and body.notes is not None:
        rec.notes = body.notes
    if "items" in fields or "subtasks" in fields:
        raw = body.items if "items" in fields else body.subtasks
        rec.subtasks = [
            {"id": str(i.get("id") or f"sub-{idx + 1}"), "text": str(i.get("text") or ""), "done": bool(i.get("done", False))}
            for idx, i in enumerate(raw or [])
            if isinstance(i, dict)
        ]
    if "done" in fields and body.done is not None:
        rec.done = bool(body.done)
        if not rec.done:
            rec.done_at = None
        elif "doneAt" not in fields and not rec.done_at:
            rec.done_at = iso_now()[:10]
    if "doneAt" in fields:
        rec.done_at = body.doneAt
    if "linkedEventId" in fields:
        rec.linked_event_id = _sanitize_linked_event_id(session, body.linkedEventId)
    if "order" in fields or "sortOrder" in fields:
        val = body.order if "order" in fields else body.sortOrder
        if val is not None:
            rec.sort_order = float(val)

    _normalize_task(rec, body.carryoverIgnored, previous_dates)
    rec.updated_at = iso_now()
    session.add(rec)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "task": serialize_task(rec)})


@router.post("/tasks/bulk")
def bulk_tasks(
    body: BulkTasksRequest,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    if body.mode == "replace":
        session.exec(delete(PlannerTask).where(PlannerTask.user_id == auth.user_id))

    count = 0
    for item in body.tasks:
        tid = (item.id or "").strip() or generate_id("t")
        _upsert_task_record(session, auth.user_id, tid, item)
        count += 1

    session.commit()
    rows = session.exec(
        select(PlannerTask)
        .where(PlannerTask.user_id == auth.user_id)
        .order_by(PlannerTask.sort_order, PlannerTask.created_at)
    ).all()
    return {"ok": True, "count": count, "tasks": [serialize_task(x) for x in rows]}


@router.delete("/tasks/{task_id}")
def delete_task(
    task_id: str,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    existing = session.get(PlannerTask, (auth.user_id, task_id.strip()))
    if existing:
        session.delete(existing)
        session.commit()
    return {"ok": True}


# ── Habits ─────────────────────────────────────────────────────────────────────


@router.get("/habits")
def get_habits(
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    rows = session.exec(
        select(PlannerHabit)
        .where(PlannerHabit.user_id == auth.user_id)
        .order_by(PlannerHabit.sort_order, PlannerHabit.id)
    ).all()
    return {"ok": True, "habits": [serialize_habit(x) for x in rows]}


@router.put("/habits/{habit_id}")
def create_or_restore_habit(
    habit_id: str,
    body: HabitPayload,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    hid = habit_id.strip()
    if not hid:
        return JSONResponse(status_code=400, content={"ok": False, "message": "无效的习惯 ID"})
    session.execute(text("BEGIN IMMEDIATE"))
    existing = session.get(PlannerHabit, (auth.user_id, hid))
    if existing:
        # A retried creation or an older app's full PUT must never replace newer logs.
        if existing.logs != body.resolved_logs():
            return JSONResponse(status_code=409, content={
                "ok": False, "code": "HABIT_CHANGED", "habit": serialize_habit(existing),
                "message": "打卡记录已变更，请刷新后重试",
            })
        return JSONResponse(content={"ok": True, "habit": serialize_habit(existing)})

    deletion = session.exec(select(PlannerHabitOperation).where(
        PlannerHabitOperation.user_id == auth.user_id,
        PlannerHabitOperation.habit_id == hid,
        PlannerHabitOperation.is_delete,
    )).first()
    if body.restoreOf != (deletion.operation_id if deletion else None):
        return _missing_habit()
    if deletion:
        deletion.is_delete = False
    rec = _upsert_habit_record(session, auth.user_id, hid, body)
    session.commit()
    session.refresh(rec)
    return JSONResponse(status_code=200, content={"ok": True, "habit": serialize_habit(rec)})


def _missing_habit() -> JSONResponse:
    return JSONResponse(status_code=404, content={
        "ok": False, "code": "HABIT_DELETED", "message": "习惯已删除",
    })


@router.patch("/habits/{habit_id}")
def update_habit(
    habit_id: str,
    body: HabitDayRequest | HabitEditRequest,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> JSONResponse:
    # Serialize settings edits, day changes and retry receipts in one transaction.
    session.execute(text("BEGIN IMMEDIATE"))
    hid = habit_id.strip()
    habit = session.get(PlannerHabit, (auth.user_id, hid))
    if not habit:
        return _missing_habit()
    key = (auth.user_id, hid, body.operationId)
    if session.get(PlannerHabitOperation, key):
        return JSONResponse(content={"ok": True, "habit": serialize_habit(habit)})

    if isinstance(body, HabitEditRequest):
        changes = body.changes()
        if any(getattr(habit, field) != body.ifCurrent[field] for field in changes):
            return JSONResponse(status_code=409, content={
                "ok": False, "code": "HABIT_CHANGED", "habit": serialize_habit(habit),
                "message": "习惯设置已变更，请核对后重新修改",
            })
        if "target" in changes and changes["target"] != habit.target:
            # The shortcut to undo a fill is tied to the old daily target.
            habit.before_fill = {}
        for field, value in changes.items():
            setattr(habit, field, value)
    else:
        error = _apply_habit_day(habit, body)
        if error is not None:
            return error

    habit.updated_at = iso_now()
    session.add(PlannerHabitOperation(user_id=auth.user_id, habit_id=hid, operation_id=body.operationId))
    result = serialize_habit(habit)
    session.commit()
    return JSONResponse(content={"ok": True, "habit": result})


def _apply_habit_day(habit: PlannerHabit, body: HabitDayRequest) -> JSONResponse | None:
    day = body.day.isoformat()
    logs = dict(habit.logs)
    before = dict(habit.before_fill or {})
    count = logs.get(day, 0)
    if body.action == "set":
        if body.expectedCount != count:
            return JSONResponse(status_code=409, content={
                "ok": False, "code": "HABIT_CHANGED", "habit": serialize_habit(habit),
                "message": "当天的打卡次数已变更，请核对后重新修改",
            })
        if habit.target == 1 and body.count not in (0, 1):
            return JSONResponse(status_code=422, content={"ok": False, "message": "单次习惯只能记录 0 或 1 次"})
        before.pop(day, None)
        if 0 < count < habit.target and body.count == habit.target:
            before[day] = count
        if body.count:
            logs[day] = body.count
        else:
            logs.pop(day, None)
    elif body.action == "increment" and count < habit.target:
        logs[day] = count + 1
    elif body.action == "fill" and count < habit.target:
        if count:
            before[day] = count
        logs[day] = habit.target
    elif body.action in ("clear", "undoFill") and count >= habit.target:
        partial = before.pop(day, 0)
        if body.action == "undoFill" and partial:
            logs[day] = partial
        else:
            logs.pop(day)

    habit.logs = logs
    habit.before_fill = before
    return None


@router.post("/habits/bulk")
def bulk_habits(
    body: BulkHabitsRequest,
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    if body.mode == "replace":
        session.exec(delete(PlannerHabit).where(PlannerHabit.user_id == auth.user_id))

    count = 0
    for idx, item in enumerate(body.habits):
        hid = (item.id or "").strip() or generate_id("h")
        _upsert_habit_record(session, auth.user_id, hid, item, fallback_order=idx)
        count += 1

    session.commit()
    rows = session.exec(
        select(PlannerHabit)
        .where(PlannerHabit.user_id == auth.user_id)
        .order_by(PlannerHabit.sort_order, PlannerHabit.id)
    ).all()
    return {"ok": True, "count": count, "habits": [serialize_habit(x) for x in rows]}


@router.delete("/habits/{habit_id}")
def delete_habit(
    habit_id: str,
    operationId: str | None = Query(default=None, min_length=1, max_length=100),
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    session.execute(text("BEGIN IMMEDIATE"))
    hid = habit_id.strip()
    existing = session.get(PlannerHabit, (auth.user_id, hid))
    if operationId and session.get(PlannerHabitOperation, (auth.user_id, hid, operationId)):
        return {"ok": True}
    if existing:
        # A backup or demo restore can reintroduce an ID. Only the latest
        # deletion may be undone. Receipts contain no habit content.
        for marker in session.exec(select(PlannerHabitOperation).where(
            PlannerHabitOperation.user_id == auth.user_id, PlannerHabitOperation.habit_id == hid,
            PlannerHabitOperation.is_delete,
        )):
            marker.is_delete = False
        session.add(PlannerHabitOperation(
            user_id=auth.user_id, habit_id=hid, operation_id=operationId or generate_id("del"), is_delete=True,
        ))
        session.delete(existing)
        session.commit()
    return {"ok": True}


@router.post("/reset-demo")
def reset_planner_demo(
    auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
) -> dict:
    user = session.get(User, auth.user_id)
    if user:
        seed_planner_for_user(session, user, reset=True)
    lists = session.exec(
        select(PlannerList)
        .where(PlannerList.user_id == auth.user_id)
        .order_by(PlannerList.sort_order, PlannerList.id)
    ).all()
    tasks = session.exec(
        select(PlannerTask)
        .where(PlannerTask.user_id == auth.user_id)
        .order_by(PlannerTask.sort_order, PlannerTask.created_at)
    ).all()
    habits = session.exec(
        select(PlannerHabit)
        .where(PlannerHabit.user_id == auth.user_id)
        .order_by(PlannerHabit.sort_order, PlannerHabit.id)
    ).all()
    return {
        "ok": True,
        "plannerLists": [serialize_list(x) for x in lists],
        "plannerTasks": [serialize_task(x) for x in tasks],
        "plannerHabits": [serialize_habit(x) for x in habits],
    }
