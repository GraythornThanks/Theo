from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlmodel import Session, func, select

from ..deps import get_session
from ..models import MealEventRecord, PlannerTask, RecipeRecord, User
from ..services import needs_bootstrap

router = APIRouter(tags=["health"])


@router.get("/health")
@router.get("/api/health")
def health(session: Session = Depends(get_session)) -> dict:
    user_count = session.exec(select(func.count()).select_from(User)).one()
    recipe_count = session.exec(select(func.count()).select_from(RecipeRecord)).one()
    event_count = session.exec(select(func.count()).select_from(MealEventRecord)).one()
    task_count = session.exec(select(func.count()).select_from(PlannerTask)).one()
    return {
        "ok": True,
        "service": "theo-api",
        "version": "1.0.0",
        "storage": "sqlite-wal",
        "needsBootstrap": needs_bootstrap(session),
        "counts": {
            "users": user_count,
            "recipes": recipe_count,
            "events": event_count,
            "tasks": task_count,
        },
    }
