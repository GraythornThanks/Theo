from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class RecipeIdea(BaseModel):
    group: Literal["learn", "record"]
    position: float = Field(default=0, allow_inf_nan=False)
    started: bool = False
    source: str = ""
    url: str = Field(default="", pattern=r"^(?:https?://[^\s]+)?$")
    image: str = Field(default="", pattern=r"^(?:/api/media/[a-f0-9]{64}\.(?:jpg|png|webp)|data:image/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)?$")


class RecipePayload(BaseModel):
    ifCurrent: dict[str, Any] | None = None
    model_config = ConfigDict(extra="ignore")

    id: str | None = None
    title: str = ""
    coverImage: str | None = None
    isPublicDemo: bool = False
    isSignature: bool = False
    isDraft: bool = False
    showOnMenu: bool | None = Field(default=None, strict=True)
    idea: RecipeIdea | None = None
    baseServings: int | None = None
    cookMinutes: int | None = None
    spiceLevel: int | None = Field(default=None, strict=True, ge=1, le=3)
    tags: list[str] = Field(default_factory=list)
    ingredientBowls: list[dict[str, Any]] = Field(default_factory=list)
    condiments: list[str] | None = None
    ingredients: list[dict[str, Any]] = Field(default_factory=list)
    steps: list[dict[str, Any]] = Field(default_factory=list)
    note: str | None = None
    pinnedTip: str | None = None
    sortOrder: int | None = None
    updatedAt: str | None = None


class BulkRecipesRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mode: Literal["replace", "append", "upsert"] = "replace"
    recipes: list[RecipePayload] = Field(default_factory=list)


class SaveRecipeTagsRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    tags: list[str] = Field(default_factory=list)


class MealEventPayload(BaseModel):
    ifCurrent: dict[str, Any] | None = None
    model_config = ConfigDict(extra="ignore")

    id: str | None = None
    eventType: str = "gathering"
    title: str = ""
    mealDate: str = ""
    mealSlot: str = "晚餐"
    headcount: int = 4
    orderedDishes: list[dict[str, Any]] = Field(default_factory=list)
    status: Literal["open", "locked", "done"] = "open"
    sortOrder: int | None = None
    createdAt: str | None = None


class SaveEventsRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    events: list[MealEventPayload] | None = None
    activeEventId: str | None = None


class ActiveEventRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    activeEventId: str = ""


class FridgeItemPayload(BaseModel):
    ifCurrent: dict[str, Any] | None = None
    model_config = ConfigDict(extra="ignore")

    id: str | None = None
    standardName: str = ""
    category: str = "蔬果区"
    zone: str = "冷藏"
    urgent: bool = False
    note: str | None = None
    quantity: float | None = None
    unit: str | None = None
    expireDate: str | None = None


class FridgeItemPatchRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    standardName: str | None = None
    category: str | None = None
    zone: str | None = None
    urgent: bool | None = None
    note: str | None = None
    quantity: float | None = None
    unit: str | None = None
    expireDate: str | None = None


class BulkFridgeRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mode: Literal["upsert", "replace"] = "replace"
    items: list[FridgeItemPayload] = Field(default_factory=list)


class ShoppingPlan(BaseModel):
    eventId: str
    demand: str
    extra: str | None = None
    override: bool = False
    purchased: str | None = None


class ShoppingItemPayload(BaseModel):
    ifCurrent: dict[str, Any] | None = None
    model_config = ConfigDict(extra="ignore")

    id: str | None = None
    standardName: str = ""
    category: str = "蔬果区"
    totalAmount: float | None = None
    unit: str = ""
    displayAmount: str = "适量"
    sources: list[str] = Field(default_factory=list)
    isStaple: bool = False
    plan: ShoppingPlan | None = None
    isManual: bool = False
    nonStockable: bool = False
    inFridgeHint: str | None = None
    checked: bool = False
    sortOrder: int | None = None


class ShoppingItemPatchRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    standardName: str | None = None
    category: str | None = None
    totalAmount: float | None = None
    unit: str | None = None
    displayAmount: str | None = None
    sources: list[str] | None = None
    isStaple: bool | None = None
    plan: ShoppingPlan | None = None
    isManual: bool | None = None
    nonStockable: bool | None = None
    inFridgeHint: str | None = None
    checked: bool | None = None
    sortOrder: int | None = None


class BulkShoppingRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mode: Literal["upsert", "replace"] = "replace"
    items: list[ShoppingItemPayload] = Field(default_factory=list)


class RestockShoppingRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    itemIds: list[str] | None = None
    zoneOverrides: dict[str, str] = Field(default_factory=dict)


class PutAwayShoppingRequest(RestockShoppingRequest):
    # Explicit selection never falls back to "all checked", even for an empty list.
    itemIds: list[str] = Field(min_length=1)
    destination: Literal["pantry", "fridge"]
    starchType: Literal["玉米淀粉", "红薯淀粉", "土豆淀粉"] | None = None
    # Keep IDs stable for subsequent offline edits to a newly stocked item.
    fridgeIds: dict[str, str] = Field(default_factory=dict)


class KitchenSettingsPatchRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    tags: list[str] | None = None
    activeEventId: str | None = None
    friendTaboos: list[str] | None = None
    fridgeItems: list[FridgeItemPayload] | None = None
    shoppingItems: list[ShoppingItemPayload] | None = None
    pantryStaples: list[str] | None = None
    quickMiscItems: list[str] | None = None
    quickFridgePicks: dict[str, list[str]] | None = None
    aisleCategories: list[str] | None = None
    ingredientZoneMap: dict[str, str] | None = None


class InviteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    inviteToken: str
    eventId: str


class InviteOrderRequest(InviteRequest):
    op: Literal["orderOrSecond"] = "orderOrSecond"
    recipeId: str = Field(min_length=1)
    orderedBy: str = Field(min_length=1, max_length=32, pattern="^[^、]+$")


class InviteTabooRequest(InviteRequest):
    tabooRule: str = Field(min_length=1, max_length=200)


class MediaDataUrlRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    dataUrl: str = ""


class DemoActionRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    scope: Literal["all", "planner", "kitchen"] = "all"
