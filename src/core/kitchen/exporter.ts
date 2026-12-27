import type { QuickNote } from "@/types/notes";
import { deriveIngredientsFromBowls, legacyIngredientsToBowls } from "./parser";
import { isPendingRecipe, readIdea } from "./recipeIdeas";
import { SPICE_LABELS, SPICE_LEVELS } from "@/types/kitchen";
import type { FridgeItem, MealEvent, Recipe, ShoppingItem, StorageZone } from "@/types/kitchen";
import type { Habit, Task, TaskList } from "@/types/planner";

export interface TheoBackupBundle {
  app: "theo";
  version: 2;
  exportedAt: string;
  notes?: QuickNote[];
  planner?: {
    lists: TaskList[];
    tasks: Task[];
    habits: Habit[];
  };
  kitchen?: {
    recipes: Recipe[];
    tags: string[];
    events?: MealEvent[];
    fridgeItems?: FridgeItem[];
    shoppingItems?: ShoppingItem[];
    pantryStaples?: string[];
    aisleCategories?: string[];
    ingredientZoneMap?: Record<string, string>;
    quickMiscItems?: string[];
    quickFridgePicks?: Record<string, string[]>;
    friendTaboos?: string[];
  };
}

export interface LegacyCookbookBackupBundle {
  version?: number;
  exportedAt?: string;
  recipes?: Recipe[];
  tags?: string[];
  pantryStaples?: string[];
  quickMiscItems?: string[];
  quickFridgePicks?: Record<StorageZone, string[]>;
  friendTaboos?: string[];
}

export interface ParsedBackupResult {
  ok: boolean;
  message?: string;
  format?: "theo-v2" | "kitchen-v1" | "recipes-array" | "planner-v1";
  notes?: QuickNote[];
  planner?: {
    lists: TaskList[];
    tasks: Task[];
    habits: Habit[];
  };
  recipes: Recipe[];
  tags?: string[];
  events?: MealEvent[];
  fridgeItems?: FridgeItem[];
  shoppingItems?: ShoppingItem[];
  pantryStaples?: string[];
  aisleCategories?: string[];
  ingredientZoneMap?: Record<string, string>;
  quickMiscItems?: string[];
  quickFridgePicks?: Record<string, string[]>;
  friendTaboos?: string[];
}

export function formatRecipesToMarkdown(all: Recipe[]): string {
  const recipes = all.filter(r => !isPendingRecipe(r));
  const today = new Date().toISOString().slice(0, 10);
  const header = [
    "# Theo 私房食谱集",
    "",
    `> 导出日期：${today} · 共收录 ${recipes.length} 道拿手菜`,
    "",
  ];

  const sections = recipes.map((r) => {
    const lines: string[] = [];
    const sigBadge = r.isSignature ? " `招牌`" : "";
    const draftBadge = r.isDraft ? " `暂存`" : "";
    lines.push(`## ${r.title}${sigBadge}${draftBadge}`);
    lines.push("");

    if (r.tags && r.tags.length > 0) {
      lines.push(`- **分类标签**：${r.tags.join(" · ")}`);
    }
    if (r.spiceLevel) {
      lines.push(`- **辣度**：${SPICE_LABELS[r.spiceLevel]}`);
    }
    const noteText = r.note || r.pinnedTip;
    if (noteText) {
      lines.push(`- **备注心得**：${noteText}`);
    }
    if ((r.tags && r.tags.length > 0) || r.spiceLevel || noteText) {
      lines.push("");
    }

    const batches = r.ingredientBowls || [];
    if (batches.length > 0) {
      lines.push("### 食材用料");
      for (let i = 0; i < batches.length; i += 1) {
        const b = batches[i];
        const label = b.name || `碗 ${i + 1}`;
        if (b.items.length > 0) {
          lines.push(`- **${label}**：${b.items.join("、")}`);
        }
      }
      lines.push("");
    }

    if (r.steps && r.steps.length > 0) {
      lines.push("### 烹饪步骤");
      r.steps.forEach((s, idx) => {
        const heatTag = s.heat ? `【${s.heat}】` : "";
        lines.push(`${idx + 1}. ${heatTag}${s.text}`);
      });
      lines.push("");
    }

    return lines.join("\n");
  });

  return `${[...header, sections.join("\n---\n\n")].join("\n").trim()}\n`;
}

export function buildFullBackupJson(input: {
  notes?: QuickNote[];
  planner?: {
    lists: TaskList[];
    tasks: Task[];
    habits: Habit[];
  };
  recipes: Recipe[];
  tags: string[];
  events?: MealEvent[];
  fridgeItems?: FridgeItem[];
  shoppingItems?: ShoppingItem[];
  pantryStaples: string[];
  aisleCategories?: string[];
  ingredientZoneMap?: Record<string, string>;
  quickMiscItems?: string[];
  quickFridgePicks?: Record<string, string[]>;
  friendTaboos: string[];
}): string {
  const bundle: TheoBackupBundle = {
    app: "theo",
    version: 2,
    exportedAt: new Date().toISOString(),
    ...(input.notes ? { notes: input.notes } : {}),
    ...(input.planner ? { planner: input.planner } : {}),
    kitchen: {
      recipes: input.recipes,
      tags: input.tags,
      ...(input.events ? { events: input.events } : {}),
      ...(input.fridgeItems ? { fridgeItems: input.fridgeItems } : {}),
      ...(input.shoppingItems ? { shoppingItems: input.shoppingItems } : {}),
      pantryStaples: input.pantryStaples,
      ...(input.aisleCategories ? { aisleCategories: input.aisleCategories } : {}),
      ...(input.ingredientZoneMap ? { ingredientZoneMap: input.ingredientZoneMap } : {}),
      ...(input.quickMiscItems ? { quickMiscItems: input.quickMiscItems } : {}),
      ...(input.quickFridgePicks ? { quickFridgePicks: input.quickFridgePicks } : {}),
      friendTaboos: input.friendTaboos,
    },
  };
  return JSON.stringify(bundle, null, 2);
}

function sanitizeRecipes(rawList: unknown[]): Recipe[] {
  const validRecipes: Recipe[] = [];
  const today = new Date().toISOString().slice(0, 10);

  for (let i = 0; i < rawList.length; i += 1) {
    const item = rawList[i] as Partial<Recipe> | null;
    if (!item || typeof item !== "object" || !String(item.title || "").trim()) {
      continue;
    }

    const bowls =
      Array.isArray(item.ingredientBowls) && item.ingredientBowls.length > 0
        ? item.ingredientBowls.map((b, bIdx) => ({
            id: b.id || `imp-b-${i}-${bIdx}`,
            name: String(b.name || `碗 ${bIdx + 1}`),
            items: Array.isArray(b.items)
              ? b.items.map((x) => String(x).trim()).filter(Boolean)
              : [],
          }))
        : legacyIngredientsToBowls(Array.isArray(item.ingredients) ? item.ingredients : []);

    const steps = Array.isArray(item.steps)
      ? item.steps
          .map((s, sIdx) => ({
            stepNo: sIdx + 1,
            text: String(s?.text || "").trim(),
            heat:
              typeof s?.heat === "string" && s.heat.trim() ? s.heat.trim() : undefined,
            imageFileId: typeof s?.imageFileId === "string" ? s.imageFileId : undefined,
            inlineIngredients: cleanStringArray(s?.inlineIngredients),
            timerSeconds:
              typeof s?.timerSeconds === "number" && s.timerSeconds > 0
                ? s.timerSeconds
                : undefined,
          }))
          .filter((s) => Boolean(s.text))
      : [];

    const isDraft = Boolean(item.isDraft) || steps.length === 0;

    validRecipes.push({
      id: String(item.id || `imp-${Date.now()}-${i}`),
      title: String(item.title).trim(),
      coverImage:
        typeof item.coverImage === "string" && item.coverImage ? item.coverImage : undefined,
      isPublicDemo: Boolean(item.isPublicDemo),
      baseServings: item.baseServings,
      cookMinutes: item.cookMinutes,
      sortOrder: item.sortOrder,
      isDraft: isDraft || undefined,
      idea: readIdea(item.idea),
      isSignature: Boolean(item.isSignature),
      showOnMenu: typeof item.showOnMenu === "boolean" || item.showOnMenu === null
        ? item.showOnMenu : undefined,
      spiceLevel: item.spiceLevel && SPICE_LEVELS.includes(item.spiceLevel) ? item.spiceLevel : null,
      tags: Array.isArray(item.tags)
        ? item.tags.map((t) => String(t).trim()).filter(Boolean)
        : [],
      ingredientBowls: bowls,
      ingredients: deriveIngredientsFromBowls(bowls, Array.isArray(item.ingredients) ? item.ingredients : []),
      steps,
      note: item.note || item.pinnedTip || undefined,
      updatedAt: item.updatedAt || today,
    });
  }

  return validRecipes;
}

function cleanStringArray(val: unknown): string[] | undefined {
  if (!Array.isArray(val)) return undefined;
  return val.map((x) => String(x).trim()).filter(Boolean);
}

export function parseBackupPayload(rawText: string): ParsedBackupResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, message: "请先粘贴 JSON 备份内容", recipes: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, message: "JSON 格式解析失败，请检查粘贴内容是否完整", recipes: [] };
  }

  // 1) Raw Recipe[] array
  if (Array.isArray(parsed)) {
    const validRecipes = sanitizeRecipes(parsed);
    if (validRecipes.length === 0) {
      return { ok: false, message: "未在 JSON 数组中找到有效菜谱", recipes: [] };
    }
    return { ok: true, format: "recipes-array", recipes: validRecipes };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, message: "JSON 根节点必须是对象或菜谱数组", recipes: [] };
  }

  const obj = parsed as Record<string, unknown>;

  // 2) Unified Theo v2 backup bundle
  if (obj.app === "theo" && obj.version === 2) {
    const plannerRaw = obj.planner as Partial<NonNullable<TheoBackupBundle["planner"]>> | undefined;
    const kitchenRaw = obj.kitchen as Partial<NonNullable<TheoBackupBundle["kitchen"]>> | undefined;

    const planner =
      plannerRaw &&
      typeof plannerRaw === "object" &&
      (Array.isArray(plannerRaw.lists) ||
        Array.isArray(plannerRaw.tasks) ||
        Array.isArray(plannerRaw.habits))
        ? {
            lists: Array.isArray(plannerRaw.lists) ? plannerRaw.lists : [],
            tasks: Array.isArray(plannerRaw.tasks) ? plannerRaw.tasks : [],
            habits: Array.isArray(plannerRaw.habits) ? plannerRaw.habits : [],
          }
        : undefined;

    const validRecipes = Array.isArray(kitchenRaw?.recipes)
      ? sanitizeRecipes(kitchenRaw.recipes)
      : [];

    if (obj.notes !== undefined && !Array.isArray(obj.notes)) {
      return { ok: false, recipes: [], message: "随手记备份格式错误" };
    }
    const notes = obj.notes as QuickNote[] | undefined;
    if (!notes?.length && !planner && validRecipes.length === 0 && !kitchenRaw) {
      return { ok: false, message: "Theo 备份文件中没有可导入的记录", recipes: [] };
    }

    return {
      ok: true,
      format: "theo-v2",
      planner,
      notes,
      recipes: validRecipes,
      tags: cleanStringArray(kitchenRaw?.tags),
      events: Array.isArray(kitchenRaw?.events) ? kitchenRaw.events : undefined,
      fridgeItems: Array.isArray(kitchenRaw?.fridgeItems) ? kitchenRaw.fridgeItems : undefined,
      shoppingItems: Array.isArray(kitchenRaw?.shoppingItems)
        ? kitchenRaw.shoppingItems
        : undefined,
      pantryStaples: cleanStringArray(kitchenRaw?.pantryStaples),
      aisleCategories: cleanStringArray(kitchenRaw?.aisleCategories),
      ingredientZoneMap:
        kitchenRaw?.ingredientZoneMap &&
        typeof kitchenRaw.ingredientZoneMap === "object" &&
        !Array.isArray(kitchenRaw.ingredientZoneMap)
          ? (kitchenRaw.ingredientZoneMap as Record<string, string>)
          : undefined,
      quickMiscItems: cleanStringArray(kitchenRaw?.quickMiscItems),
      quickFridgePicks:
        kitchenRaw?.quickFridgePicks &&
        typeof kitchenRaw.quickFridgePicks === "object" &&
        !Array.isArray(kitchenRaw.quickFridgePicks)
          ? (kitchenRaw.quickFridgePicks as Record<string, string[]>)
          : undefined,
      friendTaboos: cleanStringArray(kitchenRaw?.friendTaboos),
    };
  }

  // 3) Legacy Planner v1 AppData ({ v: 1, tasks, lists, habits })
  if (
    obj.v === 1 &&
    Array.isArray(obj.tasks) &&
    Array.isArray(obj.lists) &&
    Array.isArray(obj.habits)
  ) {
    return {
      ok: true,
      format: "planner-v1",
      planner: {
        lists: obj.lists as TaskList[],
        tasks: obj.tasks as Task[],
        habits: obj.habits as Habit[],
      },
      recipes: [],
    };
  }

  // 4) Legacy liwa-kitchen v1 backup ({ version: 1, recipes, tags, ... })
  const legacy = obj as LegacyCookbookBackupBundle;
  if (Array.isArray(legacy.recipes)) {
    const validRecipes = sanitizeRecipes(legacy.recipes);
    if (validRecipes.length === 0) {
      return { ok: false, message: "JSON 中没有找到有效的菜谱记录", recipes: [] };
    }
    return {
      ok: true,
      format: "kitchen-v1",
      recipes: validRecipes,
      tags: cleanStringArray(legacy.tags),
      pantryStaples: cleanStringArray(legacy.pantryStaples),
      quickMiscItems: cleanStringArray(legacy.quickMiscItems),
      quickFridgePicks:
        legacy.quickFridgePicks &&
        typeof legacy.quickFridgePicks === "object" &&
        !Array.isArray(legacy.quickFridgePicks)
          ? legacy.quickFridgePicks
          : undefined,
      friendTaboos: cleanStringArray(legacy.friendTaboos),
    };
  }

  return { ok: false, message: "未识别的 JSON 备份格式", recipes: [] };
}
