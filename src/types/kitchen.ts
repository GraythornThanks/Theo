import type { QuickNote } from "@/types/notes";
import type { AccountUser, AuthType, UserRole } from "./auth";
import type { Habit, Task, TaskList } from "./planner";

export type IngredientRole = "main" | "sub" | "seasoning";

export type AisleCategory =
  | "蔬果区"
  | "肉禽蛋"
  | "水产区"
  | "豆制品冷藏"
  | "粮油调味"
  | "酒水零食其他"
  | (string & {});

export interface IngredientDictEntry {
  standardName: string;
  aliases: string[];
  category: AisleCategory;
  defaultUnit: string;
  defaultShelfDays: number;
  isDefaultStaple: boolean;
}

/**
 * 按“碗”组织的备菜分组：需要提前切配或兑成碗汁的食材
 */
export interface IngredientBowl {
  id: string;
  name: string;
  items: string[];
}

export interface RecipeIngredient {
  rawName: string;
  standardName: string;
  category: AisleCategory;
  amount: number | null;
  unit: string;
  amountText?: string;
  role: IngredientRole;
}

export const STEP_HEAT_OPTIONS = [
  "大火",
  "中火",
  "小火",
  "中小火",
  "大火转小火",
  "大火转中火",
  "中火转小火",
  "关火",
] as const;

export type StepHeat = (typeof STEP_HEAT_OPTIONS)[number] | (string & {});

export interface RecipeStep {
  stepNo: number;
  text: string;
  heat?: StepHeat;
  timerSeconds?: number;
  imageFileId?: string;
  inlineIngredients?: string[];
}

export const SPICE_LEVELS = [1, 2, 3] as const;
export type SpiceLevel = (typeof SPICE_LEVELS)[number];
export const SPICE_LABELS: Record<SpiceLevel, string> = { 1: "微辣", 2: "中辣", 3: "特辣" };

export type IdeaGroup = "learn" | "record";

/** Active in 待收录 only while the recipe is a draft. Never a public cover. */
export interface RecipeIdea {
  group: IdeaGroup;
  position: number;
  started: boolean;
  source: string;
  url: string;
  image: string;
}

export interface Recipe {
  id: string;
  title: string;
  coverImage?: string | null;
  isPublicDemo?: boolean;
  isSignature?: boolean;
  isDraft?: boolean;
  /** true/false is the owner's choice. Null or absent follows the category. */
  showOnMenu?: boolean | null;
  idea?: RecipeIdea | null;
  baseServings?: number;
  cookMinutes?: number;
  spiceLevel?: SpiceLevel | null;
  tags: string[];
  ingredientBowls: IngredientBowl[];
  condiments?: string[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  note?: string;
  pinnedTip?: string;
  sortOrder?: number;
  updatedAt?: string;
}

export type MealSlot = "早餐" | "午餐" | "下午茶" | "晚餐" | "宵夜" | "夜宵" | "家宴聚餐";

export type EventStatus = "open" | "locked" | "done";

export interface OrderedDish {
  recipeId: string;
  portions?: number;
  servings?: number;
  orderedBy: string;
  note?: string;
}

export interface MealEvent {
  id: string;
  eventType: "daily" | "gathering" | (string & {});
  title: string;
  mealDate: string; // YYYY-MM-DD
  mealSlot: MealSlot | (string & {});
  headcount?: number;
  orderedDishes: OrderedDish[];
  inviteActive?: boolean;
  guestTaboos?: string[];
  status: EventStatus;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type StorageZone = "冷藏" | "冷冻" | "常温";

export const STORAGE_ZONES: readonly StorageZone[] = ["冷藏", "冷冻", "常温"] as const;

export const STARCH_TYPES = ["玉米淀粉", "红薯淀粉", "土豆淀粉"] as const;
export type StarchType = typeof STARCH_TYPES[number];
export type PutAwayTarget =
  | { destination: "pantry"; starchType?: StarchType }
  | { destination: "fridge"; zone?: StorageZone };

export interface FridgeItem {
  id: string;
  standardName: string;
  category: AisleCategory;
  zone?: StorageZone;
  urgent?: boolean;
  note?: string | null;
  quantity?: number | null;
  unit?: string | null;
  expireDate?: string | null;
  updatedAt?: string;
}

/** Provenance of a generated requirement, independent of the quantity left to buy. */
export interface ShoppingPlan {
  eventId: string;
  demand: string;
  extra?: string;
  override?: boolean;
  purchased?: string;
}

export interface ShoppingItem {
  plan?: ShoppingPlan | null;
  id: string;
  standardName: string;
  category: AisleCategory;
  totalAmount?: number | null;
  unit: string;
  displayAmount: string;
  sources: string[];
  isStaple: boolean;
  isManual?: boolean;
  nonStockable?: boolean;
  inFridgeHint?: string | null;
  checked: boolean;
  sortOrder?: number;
  updatedAt?: string;
}

export interface PutAwayShopping {
  itemIds: string[];
  destination: "pantry" | "fridge";
  starchType?: StarchType;
  zoneOverrides?: Record<string, StorageZone>;
  fridgeIds?: Record<string, string>;
}

export interface KitchenSettings {
  activeEventId: string;
  pantryStaples: string[];
  aisleCategories: string[];
  ingredientZoneMap: Record<string, string>;
  quickMiscItems: string[];
  quickFridgePicks: Record<string, string[]>;
  friendTaboos: string[];
  updatedAt?: string;
}

export interface SpaceSnapshotPayload {
  revision?: number;
  notes?: QuickNote[];
  ok: boolean;
  authenticated: boolean;
  role: UserRole;
  user: AccountUser;
  authType: AuthType;
  token?: string;
  expiresAt?: string | null;
  needsBootstrap?: boolean;
  // Planner domain
  plannerInitialized: boolean;
  plannerLists: TaskList[];
  plannerTasks: Task[];
  plannerHabits: Habit[];
  // Kitchen domain
  recipes: Recipe[];
  tags: string[];
  recipeTags: string[];
  events: MealEvent[];
  activeEventId: string;
  fridgeItems: FridgeItem[];
  shoppingItems: ShoppingItem[];
  kitchenSettings: KitchenSettings;
  pantryStaples: string[];
  aisleCategories: string[];
  ingredientZoneMap: Record<string, string>;
  quickMiscItems: string[];
  quickFridgePicks: Record<string, string[]>;
  friendTaboos: string[];
}

export interface KitchenSnapshotCache {
  recipes: Recipe[];
  tags: string[];
  events: MealEvent[];
  activeEventId: string;
  fridgeItems: FridgeItem[];
  shoppingItems: ShoppingItem[];
  pantryStaples: string[];
  aisleCategories: string[];
  ingredientZoneMap: Record<string, string>;
  quickMiscItems: string[];
  quickFridgePicks: Record<string, string[]>;
  friendTaboos: string[];
  cachedAt: string;
}

export type InviteRecipe = Pick<Recipe, "id" | "title" | "coverImage" | "spiceLevel" | "tags"> & {
  ingredientNames: string[];
};

export type InviteEvent = Pick<MealEvent, "id" | "title" | "mealDate" | "mealSlot" | "orderedDishes" | "status">;

export interface InviteBootstrapPayload {
  ok: boolean;
  message?: string;
  event: InviteEvent;
  recipes: InviteRecipe[];
  tags: string[];
}
