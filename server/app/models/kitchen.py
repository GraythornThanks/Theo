from typing import Any

from sqlalchemy import JSON, Column, Index
from sqlmodel import Field, SQLModel


class RecipeRecord(SQLModel, table=True):
    __tablename__ = "recipes"

    id: str = Field(primary_key=True)
    title: str
    cover_image: str | None = Field(default=None)
    is_public_demo: bool = Field(default=False)
    is_signature: bool = Field(default=False)
    is_draft: bool = Field(default=False, index=True)
    show_on_menu: bool | None = None  # None follows the recipe category.
    idea: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON(none_as_null=True)))
    base_servings: int | None = Field(default=None)
    cook_minutes: int | None = Field(default=None)
    spice_level: int | None = Field(default=None)
    note: str = Field(default="")
    tags: list[str] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    ingredient_bowls: list[dict[str, Any]] = Field(
        default_factory=list, sa_column=Column(JSON, nullable=False)
    )
    ingredients: list[dict[str, Any]] = Field(
        default_factory=list, sa_column=Column(JSON, nullable=False)
    )
    steps: list[dict[str, Any]] = Field(
        default_factory=list, sa_column=Column(JSON, nullable=False)
    )
    sort_order: int = Field(default=0, index=True)
    created_at: str
    updated_at: str


class RecipeTagRecord(SQLModel, table=True):
    __tablename__ = "recipe_tags"

    name: str = Field(primary_key=True)
    sort_order: int = Field(default=0, index=True)
    created_at: str


class MealEventRecord(SQLModel, table=True):
    __tablename__ = "meal_events"

    id: str = Field(primary_key=True)
    event_type: str = Field(default="gathering")
    title: str
    meal_date: str = Field(index=True)
    meal_slot: str = Field(default="晚餐")
    headcount: int = Field(default=4)
    status: str = Field(default="open", index=True)  # "open" | "locked" | "done"
    invite_token: str | None = Field(default=None)
    guest_taboos: list[str] | None = Field(default=None, sa_column=Column(JSON, nullable=True))
    ordered_dishes: list[dict[str, Any]] = Field(
        default_factory=list, sa_column=Column(JSON, nullable=False)
    )
    sort_order: int = Field(default=0)
    created_at: str
    updated_at: str


class FridgeItemRecord(SQLModel, table=True):
    __tablename__ = "fridge_items"
    __table_args__ = (Index("ix_fridge_items_zone_urgent", "zone", "urgent"),)

    id: str = Field(primary_key=True)
    standard_name: str = Field(index=True)
    category: str = Field(default="蔬果区")
    zone: str = Field(default="冷藏", index=True)  # "冷藏" | "冷冻" | "常温"
    urgent: bool = Field(default=False, index=True)
    note: str | None = Field(default=None)
    quantity: float | None = Field(default=None)
    unit: str | None = Field(default=None)
    expire_date: str | None = Field(default=None)
    created_at: str
    updated_at: str


class ShoppingItemRecord(SQLModel, table=True):
    __tablename__ = "shopping_items"
    __table_args__ = (Index("ix_shopping_items_checked_staple", "checked", "is_staple"),)

    id: str = Field(primary_key=True)
    standard_name: str = Field(index=True)
    category: str = Field(default="蔬果区")
    total_amount: float | None = Field(default=None)
    unit: str = Field(default="")
    display_amount: str = Field(default="适量")
    sources: list[str] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    is_staple: bool = Field(default=False, index=True)
    plan: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON(none_as_null=True)))
    is_manual: bool = Field(default=False)
    non_stockable: bool = Field(default=False)
    in_fridge_hint: str | None = Field(default=None)
    checked: bool = Field(default=False, index=True)
    sort_order: int = Field(default=0)
    updated_at: str


class KitchenSettingsRecord(SQLModel, table=True):
    __tablename__ = "kitchen_settings"

    id: str = Field(default="default", primary_key=True)
    active_event_id: str = Field(default="")
    invite_token: str = Field(default="")  # Legacy column, never used for authorization.
    pantry_staples: list[str] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    aisle_categories: list[str] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    ingredient_zone_map: dict[str, str] = Field(
        default_factory=dict, sa_column=Column(JSON, nullable=False)
    )
    quick_misc_items: list[str] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    quick_fridge_picks: dict[str, list[str]] = Field(
        default_factory=dict, sa_column=Column(JSON, nullable=False)
    )
    friend_taboos: list[str] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    updated_at: str
