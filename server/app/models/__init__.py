from sqlalchemy import Column, Integer, Table
from sqlmodel import SQLModel

from .auth import ApiToken, User, UserSession
from .kitchen import (
    FridgeItemRecord,
    KitchenSettingsRecord,
    MealEventRecord,
    RecipeRecord,
    RecipeTagRecord,
    ShoppingItemRecord,
)
from .note import Note
from .planner import PlannerHabit, PlannerHabitOperation, PlannerList, PlannerTask

# The trigger-maintained cursor has one row and no primary key. Register
# its schema so Alembic keeps it when comparing the workspace tables.
space_revision = Table("space_revision", SQLModel.metadata, Column("value", Integer, nullable=False))

__all__ = [
    "space_revision",
    "User",
    "Note",
    "UserSession",
    "ApiToken",
    "PlannerList",
    "PlannerTask",
    "PlannerHabit",
    "PlannerHabitOperation",
    "RecipeRecord",
    "RecipeTagRecord",
    "MealEventRecord",
    "FridgeItemRecord",
    "ShoppingItemRecord",
    "KitchenSettingsRecord",
]
