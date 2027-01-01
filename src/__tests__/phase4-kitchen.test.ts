import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRepository } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";
import {
  APP_PACKAGE_ID,
  compareSemver,
  isRemoteNewer,
  resolvePublicOrigin,
} from "@/adapters/updater";
import { AppRoutes } from "@/App";
import { OrderedDishList } from "@/components/kitchen/OrderReview";
import { RecipeSpice } from "@/components/kitchen/RecipeSpice";
import { aggregateShoppingList } from "@/core/kitchen/aggregator";
import { duplicateDish, inGroup, isPendingRecipe, moveIdea, newIdea, referenceUrl } from "@/core/kitchen/recipeIdeas";
import {
  classifyShoppingMisc,
  DEFAULT_PANTRY_STAPLES,
  normalizeIngredient,
} from "@/core/kitchen/dict/ingredients";
import {
  buildFullBackupJson,
  formatRecipesToMarkdown,
  parseBackupPayload,
} from "@/core/kitchen/exporter";
import { formatMealDate } from "@/core/kitchen/formatDate";
import { matchRecipesByFridge } from "@/core/kitchen/matcher";
import { createPantryMatcher } from "@/core/kitchen/pantry";
import { isOnGuestMenu } from "@/core/kitchen/menuVisibility";
import {
  deriveIngredientsFromBowls,
  extractStepHeat,
  extractTimerSeconds,
  parseRecipeText,
} from "@/core/kitchen/parser";
import { detectRecipeTabooConflicts } from "@/core/kitchen/taboo";
import { buildStepSegments } from "@/core/kitchen/timerTokens";
import { InvitePage } from "@/pages/public/InvitePage";
import { useAuthStore } from "@/stores/authStore";
import { useKitchenStore } from "@/stores/kitchenStore";
import { usePlannerStore } from "@/stores/plannerStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { formatClock, useTimerStore } from "@/stores/timerStore";
import { useToastStore } from "@/stores/toastStore";
import type { MealEvent, Recipe } from "@/types/kitchen";

const originalFetch = globalThis.fetch;

function makeSampleRecipe(overrides: Partial<Recipe> = {}): Recipe {
  const bowls = overrides.ingredientBowls ?? [
    { id: "b1", name: "主料", items: ["牛腩 600g 切大块", "白萝卜 1根 滚刀块"] },
    { id: "b2", name: "料头", items: ["生姜 5片", "大蒜 4瓣"] },
    { id: "b3", name: "调料", items: ["柱侯酱 2大勺", "蚝油 1勺", "生抽 1勺"] },
  ];
  return {
    id: "rec-brisket",
    title: "广式柱侯酱焖牛腩",
    isSignature: true,
    isDraft: false,
    tags: ["🐮 牛肉", "🥣 汤羹"],
    ingredientBowls: bowls,
    ingredients: deriveIngredientsFromBowls(bowls),
    steps: [
      {
        stepNo: 1,
        text: "牛腩冷水下锅焯水 5 分钟撇浮沫。",
        heat: "大火",
        timerSeconds: 300,
      },
      {
        stepNo: 2,
        text: "加柱侯酱炒香后冲开水，大火转小火慢焖 45 分钟。",
        heat: "大火转小火",
        timerSeconds: 2700,
      },
    ],
    note: "柱侯酱小火炒香最关键",
    updatedAt: "2026-12-16T00:00:00.000Z",
    ...overrides,
  };
}

function makeSampleEvent(recipeId = "rec-brisket"): MealEvent {
  return {
    id: "evt-1",
    eventType: "gathering",
    title: "周六老友小聚",
    mealDate: "2026-12-19",
    mealSlot: "晚餐",
    headcount: 4,
    status: "open",
    orderedDishes: [{ recipeId, portions: 2, orderedBy: "主理人", note: "少放点油" }],
  };
}

function setAuthedOwner() {
  useAuthStore.setState({
    authenticated: true,
    initialized: true,
    needsBootstrap: false,
    loading: false,
    user: { id: "usr-1", username: "owner", role: "owner" },
    role: "owner",
    authType: "session",
    friendTaboos: [],
  });
}

beforeEach(async () => {
  storage.resetMemoryStorageForTests();
  await apiRepository.clearSyncQueue();
  usePlannerStore.getState().resetStore();
  useRecipeStore.getState().resetStore();
  useKitchenStore.getState().resetStore();
  useTimerStore.getState().resetStore();
  useToastStore.getState().clear();
  useAuthStore.setState({
    authenticated: false,
    initialized: true,
    needsBootstrap: false,
    loading: false,
    user: null,
    role: "guest",
    authType: null,
    friendTaboos: [],
    apiTokens: [],
  });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("Phase 4 Kitchen Core Engines", () => {
  it.each(["玉米淀粉", "红薯淀粉", "土豆淀粉", "木薯淀粉"])("only substitutes %s for generic starch", (type) => {
    const match = createPantryMatcher([type]);
    expect(match("淀粉")).toBe(type);
    expect(match(type)).toBe(type);
    expect(match(type === "土豆淀粉" ? "玉米淀粉" : "土豆淀粉")).toBeUndefined();
    expect(match("面粉")).toBeUndefined();
    expect(normalizeIngredient(type).category).toBe("粮油调味");
    expect(normalizeIngredient(type).standardName).toBe(type);
    expect(DEFAULT_PANTRY_STAPLES).not.toContain(type);
  });

  it("keeps generic and specific starch quantities separate even on old recipes", () => {
    const match = createPantryMatcher(["面粉", "玉米面", "淀粉面粉", "土豆粉", "淀粉肠", "花生粉"]);
    expect(match("淀粉")).toBeUndefined();
    expect(createPantryMatcher(["淀粉"])("红薯淀粉")).toBeUndefined();
    expect(createPantryMatcher(["马铃薯淀粉"])("土豆淀粉")).toBe("马铃薯淀粉");
    const bowls = [{ id: "b", name: "腌料", items: ["牛腩 500g", "淀粉 2勺", "玉米淀粉 3勺", "红薯淀粉 4勺"] }];
    const recipe = makeSampleRecipe({ ingredientBowls: bowls });
    recipe.ingredients[1].standardName = "淀粉面粉";
    recipe.ingredients[2].standardName = "淀粉面粉";
    const shopping = aggregateShoppingList([{ recipe }], ["淀粉面粉", "红薯淀粉"]);
    expect(shopping).toEqual(expect.arrayContaining([
      expect.objectContaining({ standardName: "淀粉", displayAmount: "2勺", isStaple: true }),
      expect.objectContaining({ standardName: "玉米淀粉", displayAmount: "3勺", isStaple: false }),
      expect.objectContaining({ standardName: "红薯淀粉", displayAmount: "4勺", isStaple: true }),
    ]));
    const fridge = [{ id: "beef", standardName: "牛腩", category: "肉禽蛋" }];
    expect(matchRecipesByFridge([recipe], fridge, ["红薯淀粉"])[0].missingMain).toEqual(["玉米淀粉"]);
    expect(matchRecipesByFridge([recipe], fridge, ["红薯淀粉", "玉米淀粉"])[0].status).toBe("ready");
    expect(recipe.ingredients[2].standardName).toBe("淀粉面粉");
  });

  it("normalizes ingredients, classifies misc items, and parses free-form recipe text", () => {
    expect(normalizeIngredient("番茄").category).toBe("蔬果区");
    expect(normalizeIngredient("鸡粉").isDefaultStaple).toBe(true);
    expect(classifyShoppingMisc("厨房纸").nonStockable).toBe(true);
    expect(classifyShoppingMisc("冰可乐").category).toBe("酒水零食其他");

    const raw = [
      "番茄炒蛋",
      "【主料】",
      "番茄 2个 切块",
      "鸡蛋 3个 打散",
      "【调料】",
      "食盐 1小勺、白糖 半勺",
      "步骤：",
      "1. 【大火】热油下蛋液划散盛出，约 30 秒。",
      "2. 中火煸炒番茄 3 分钟出汁，回锅蛋块翻匀出锅。",
    ].join("\n");

    const parsed = parseRecipeText(raw);
    expect(parsed.title).toBe("番茄炒蛋");
    expect(parsed.ingredientBowls).toHaveLength(2);
    expect(parsed.steps).toHaveLength(2);
    expect(parsed.steps[0].heat).toBe("大火");
    expect(parsed.steps[0].timerSeconds).toBe(30);
    expect(parsed.steps[1].heat).toBe("中火");
    expect(parsed.steps[1].timerSeconds).toBe(180);
    expect(extractStepHeat("大火转小火慢炖")).toBe("大火转小火");
    expect(extractTimerSeconds("小火焖15分钟")).toBe(900);
  });

  it("extracts inline timer tokens and detects taboo conflicts accurately", () => {
    const recipe = makeSampleRecipe();
    const segs = buildStepSegments(recipe.steps[0]);
    const timerSeg = segs.find((s) => s.type === "timer");
    expect(timerSeg).toBeDefined();
    if (timerSeg?.type === "timer") {
      expect(timerSeg.seconds).toBe(300);
    }

    // Keep the oyster sauce exception for preferences, but ask about the label for allergies.
    expect(detectRecipeTabooConflicts(recipe, ["小明：不吃海鲜"])).toHaveLength(0);
    expect(detectRecipeTabooConflicts(recipe, ["小明：海鲜过敏"])).toMatchObject([
      { level: "review", source: "seasoning", matchedItems: ["蚝油"] },
    ]);
    // Beef taboo catches 牛腩
    const beefHits = detectRecipeTabooConflicts(recipe, ["小红：不吃牛肉"]);
    expect(beefHits).toHaveLength(1);
    expect(beefHits[0].person).toBe("小红");
    expect(beefHits[0].matchedItems.some((m) => m.includes("牛"))).toBe(true);
  });

  it("matches fridge items with null quantity and aggregates shopping list cleanly", () => {
    const recipe = makeSampleRecipe();
    // Backend SQLModel returns null for unset quantity/unit/note/expireDate
    const fridge = [
      {
        id: "fr-1",
        standardName: "牛腩",
        category: "肉禽蛋",
        zone: "冷冻" as const,
        urgent: true,
        quantity: null,
        unit: null,
        note: null,
        expireDate: null,
      },
      {
        id: "fr-2",
        standardName: "白萝卜",
        category: "蔬果区",
        zone: "冷藏" as const,
        urgent: false,
        quantity: null,
        unit: null,
        note: "1根",
        expireDate: null,
      },
    ];

    const matches = matchRecipesByFridge([recipe], fridge, DEFAULT_PANTRY_STAPLES);
    expect(matches).toHaveLength(1);
    expect(matches[0].status).toBe("ready");
    expect(matches[0].usesExpiringSoon).toBe(true);

    const shop = aggregateShoppingList(
      [{ recipe, portions: 2 }],
      DEFAULT_PANTRY_STAPLES,
      fridge,
    );
    const brisketShop = shop.find((i) => i.standardName === "牛腩");
    expect(brisketShop?.displayAmount).toBe("1200g");
    expect(brisketShop?.inFridgeHint).toBe("冰箱冷冻已有");
    const radishShop = shop.find((i) => i.standardName === "白萝卜");
    expect(radishShop?.inFridgeHint).toBe("冰箱已有 1根");
  });

  it("uses one id for a private idea, a resumable draft and the finished recipe", async () => {
    const r = newIdea([], "learn", "  脆皮烧肉  ");
    const store = useRecipeStore.getState();
    await store.upsertRecipe(r);
    expect(store.getDraftRecipes()).toHaveLength(0);
    expect(store.getCompletedRecipes()).toHaveLength(0);
    expect(isOnGuestMenu(r)).toBe(false);
    expect(formatRecipesToMarkdown([r])).not.toContain(r.title);
    expect(aggregateShoppingList([{ recipe: { ...r, ingredients: makeSampleRecipe().ingredients } }], [])).toEqual([]);
    store.setStatusFilter("ideas");
    expect(store.getVisibleRecipes()).toHaveLength(1);
    expect(await store.markRecipeCompleted(r.id)).toBe(false);
    const started = { ...r, idea: { ...r.idea, source: "老饭骨", started: true }, steps: [{ stepNo: 1, text: "烤肉" }] };
    await store.upsertRecipe(started);
    store.setKeyword("饭骨");
    expect(store.getVisibleRecipes()).toHaveLength(1);
    expect(store.getDraftRecipes()).toHaveLength(1);
    expect(await store.markRecipeCompleted(r.id)).toBe(true);
    expect(store.getVisibleRecipes()).toHaveLength(0);
    expect(store.getDraftRecipes()).toHaveLength(0);
    expect(store.getCompletedRecipes()[0].idea?.source).toBe("老饭骨");
    expect(useRecipeStore.getState().recipes).toHaveLength(1);
  });

  it("keeps same-name variants and their event references when restoring a Theo backup", async () => {
    const local = makeSampleRecipe({ id: "local", note: "本地做法", showOnMenu: false });
    const first = makeSampleRecipe({ id: "braised", note: "小火慢炖" });
    const second = makeSampleRecipe({ id: "pressure", note: "高压锅" });
    const parsed = parseBackupPayload(buildFullBackupJson({
      recipes: [first, second], events: [makeSampleEvent(second.id)],
      tags: [], pantryStaples: [], friendTaboos: [],
    }));
    useRecipeStore.setState({ recipes: [local] });
    const store = useRecipeStore.getState();
    expect(await store.mergeImportedData(parsed.recipes)).toEqual({ added: 2, updated: 0 });
    expect(store.getById(local.id)).toEqual(local);
    expect(store.getById(first.id)?.note).toBe(first.note);
    const orderedId = parsed.events![0].orderedDishes[0].recipeId;
    expect(store.getById(orderedId)?.note).toBe(second.note);

    const renamed = { ...parsed.recipes[1], title: "高压锅焖牛腩" };
    expect(await store.mergeImportedData([parsed.recipes[0], renamed])).toEqual({ added: 0, updated: 2 });
    expect(store.getById(orderedId)?.title).toBe(renamed.title);
    expect(store.getCompletedRecipes()).toHaveLength(3);
  });

  it("imports same-name legacy drafts without replacing a finished dish", async () => {
    const dish = makeSampleRecipe();
    useRecipeStore.setState({ recipes: [dish] });
    const store = useRecipeStore.getState();
    const parsed = parseBackupPayload(JSON.stringify({
      version: 1, recipes: [{ title: dish.title, note: "第一稿" }, { title: dish.title, note: "第二稿" }],
    }));
    expect(await store.mergeImportedData(parsed.recipes)).toEqual({ added: 2, updated: 0 });
    expect(store.getCompletedRecipes()).toEqual([dish]);
    expect(store.getDraftRecipes()).toHaveLength(2);
  });

  it("restores same-name ideas without overwriting recipes or importing unsafe links", async () => {
    const dish = makeSampleRecipe({ title: "XO 酱" });
    const idea = newIdea([], "record", "ＸＯ酱");
    expect(duplicateDish([dish], idea.title)).toEqual(dish);
    expect(duplicateDish([dish], dish.title, dish.id)).toBeUndefined();
    const store = useRecipeStore.getState();
    await store.upsertRecipe(dish);
    idea.title = dish.title;
    idea.idea.url = "javascript:alert(1)";
    idea.idea.image = "https://example.org/track.jpg";
    const imported = parseBackupPayload(JSON.stringify([idea]));
    await store.mergeImportedData(imported.recipes);
    expect(store.getCompletedRecipes()[0].id).toEqual(dish.id);
    expect(store.getById(idea.id)?.idea).toEqual({ ...idea.idea, url: "", image: "" });
    expect(referenceUrl("https://example.org/video")).toBe("https://example.org/video");
    expect(referenceUrl("https://user:pass@example.org/")).toBe("");
  });

  it("reorders within and across idea groups, including tied positions", () => {
    const rows = ["a", "b", "c"].map(id => ({ ...newIdea([], "learn", id), id }));
    const move = (id: string, group: "learn" | "record", before?: string) => {
      for (const change of moveIdea(rows, id, group, before)) {
        rows[rows.findIndex(r => r.id === change.id)] = change;
      }
    };
    move("c", "learn", "b");
    expect(inGroup(rows, "learn").map(r => r.id)).toEqual(["a", "c", "b"]);
    move("a", "record");
    move("b", "record", "a");
    expect(inGroup(rows, "record").map(r => r.id)).toEqual(["b", "a"]);
    expect(rows.every(isPendingRecipe)).toBe(true);
    expect(moveIdea(rows, "b", "record", "b")).toEqual([]);
  });

  it("uses sauce defaults only for the guest menu and respects explicit choices", () => {
    const sauce = makeSampleRecipe({ title: "秘制配方", tags: ["🥫 酱料"] });
    const hidden = makeSampleRecipe({ id: "dish", showOnMenu: false });
    expect(isOnGuestMenu(sauce)).toBe(false);
    expect(isOnGuestMenu({ ...sauce, tags: ["🍶酱料", "蘸料"] })).toBe(false);
    expect(isOnGuestMenu({ ...sauce, tags: ["酱料", "🐮 牛"] })).toBe(true);
    expect(isOnGuestMenu({ ...sauce, tags: [], title: "蒜蓉辣椒酱" })).toBe(false);
    expect(isOnGuestMenu({ ...sauce, tags: [], title: "清炖牛肋条配东北苏子酱" })).toBe(true);
    expect(isOnGuestMenu({ ...sauce, showOnMenu: true })).toBe(true);
    expect(isOnGuestMenu({ ...sauce, showOnMenu: true, isDraft: true })).toBe(false);
    expect(isOnGuestMenu(hidden)).toBe(false);
    useRecipeStore.setState({ recipes: [sauce, hidden] });
    expect(useRecipeStore.getState().getCompletedRecipes()).toHaveLength(2);
  });

  it("keeps a manual visibility choice when merging legacy recipes and honors an explicit reset", async () => {
    const recipe = makeSampleRecipe({ showOnMenu: false });
    useRecipeStore.setState({ recipes: [recipe] });
    const store = useRecipeStore.getState();
    await store.mergeImportedData([makeSampleRecipe()]);
    expect(store.getById(recipe.id)?.showOnMenu).toBe(false);
    await store.mergeImportedData([makeSampleRecipe({ showOnMenu: null })]);
    expect(store.getById(recipe.id)?.showOnMenu).toBeNull();
  });

  it("exports & parses unified Theo v2, legacy kitchen v1, raw Recipe[], and legacy Planner v1 backups", () => {
    const recipe = makeSampleRecipe({ spiceLevel: 2, showOnMenu: false });
    const jsonV2 = buildFullBackupJson({
      planner: { lists: [], tasks: [], habits: [] },
      recipes: [recipe],
      tags: ["🐮 牛肉"],
      pantryStaples: ["食盐"],
      friendTaboos: ["小明：不吃香菜"],
    });
    const parsedV2 = parseBackupPayload(jsonV2);
    expect(parsedV2.ok).toBe(true);
    expect(parsedV2.format).toBe("theo-v2");
    expect(parsedV2.recipes).toHaveLength(1);
    expect(parsedV2.recipes[0].spiceLevel).toBe(2);
    expect(parsedV2.recipes[0].showOnMenu).toBe(false);
    expect(parsedV2.planner).toBeDefined();

    // Legacy kitchen v1
    const parsedKitchenV1 = parseBackupPayload(
      JSON.stringify({ version: 1, recipes: [recipe], tags: ["🐮 牛肉"] }),
    );
    expect(parsedKitchenV1.ok).toBe(true);
    expect(parsedKitchenV1.format).toBe("kitchen-v1");

    // Raw Recipe[]
    const parsedArray = parseBackupPayload(JSON.stringify([recipe]));
    expect(parsedArray.ok).toBe(true);
    expect(parsedArray.format).toBe("recipes-array");

    // Legacy Planner v1
    const parsedPlannerV1 = parseBackupPayload(
      JSON.stringify({ v: 1, lists: [], tasks: [], habits: [] }),
    );
    expect(parsedPlannerV1.ok).toBe(true);
    expect(parsedPlannerV1.format).toBe("planner-v1");

    // Markdown export
    const md = formatRecipesToMarkdown([recipe]);
    expect(md).toContain("# Theo 私房食谱集");
    expect(md).toContain("## 广式柱侯酱焖牛腩 `招牌`");
    expect(md).toContain("**辣度**：中辣");
  });

  it("leaves legacy recipes and invalid imported spice levels unrated", () => {
    const { recipes } = parseBackupPayload(JSON.stringify([
      { title: "清蒸鱼" },
      { title: "炒鸡", spiceLevel: 4 },
      { title: "豆腐", spiceLevel: "1" },
    ]));
    expect(recipes.map((r) => r.spiceLevel)).toEqual([null, null, null]);
    expect(formatRecipesToMarkdown(recipes)).not.toContain("辣度");
    expect(renderToStaticMarkup(React.createElement(RecipeSpice, {}))).toBe("");
  });

  it("shows one, two or three peppers for the corresponding spice level", () => {
    for (const [level, label] of [[1, "微辣"], [2, "中辣"], [3, "特辣"]] as const) {
      const html = renderToStaticMarkup(React.createElement(RecipeSpice, { level }));
      expect(html.match(/<svg/g)).toHaveLength(level);
      expect(html).toContain(label);
    }
  });

  it("checks updater semver comparison and zero hardcoded origin", () => {
    expect(APP_PACKAGE_ID).toBe("com.graythorn.theo");
    expect(compareSemver("0.3.0", "0.2.0")).toBe(1);
    expect(
      isRemoteNewer(
        {
          version: "0.3.0",
          versionCode: 2,
          tag: "v0.3.0",
          fileName: "theo-v0.3.0.apk",
          apkUrl: "/downloads/theo-v0.3.0.apk",
          latestUrl: "/downloads/theo.apk",
          githubReleaseUrl: "",
          githubPageUrl: "",
          source: "cloud",
        },
        { versionName: "0.2.0", versionCode: 1, canInstallPackages: true },
      ),
    ).toBe(true);
    expect(resolvePublicOrigin()).not.toContain("134.175.43.231");
    expect(formatMealDate("2026-12-19")).toContain("12月19日");
  });
});

describe("Phase 4 API Repository & Kitchen Stores", () => {
  it("credits 李娃 from either ordering action and keeps guests distinct", async () => {
    const kitchen = useKitchenStore.getState();
    await kitchen.addDishToEvent("fish");
    await kitchen.toggleDishInActiveEvent("soup");
    await kitchen.addDishToEvent("rice", "小林");
    const orders = () => kitchen.getActiveEvent()?.orderedDishes.map(dish => dish.orderedBy);
    expect(orders()).toEqual(["李娃", "李娃", "小林"]);
    await kitchen.updateDishOrderInfo("fish", { orderedBy: "小林、主理人、李娃、李娃同学" });
    expect(orders()).toEqual(["小林、李娃、李娃同学", "李娃", "小林"]);
  });

  it("rechecks starch requirements on shelf edits, put-away and reload without hiding manual purchases", async () => {
    const recipe = makeSampleRecipe({
      ingredientBowls: [{ id: "b", name: "用料", items: ["淀粉 2勺", "玉米淀粉 3勺"] }],
    });
    useRecipeStore.setState({ recipes: [recipe] });
    useKitchenStore.setState({ events: [makeSampleEvent()], pantryStaples: [] });
    const kitchen = useKitchenStore.getState();
    kitchen.rebuildShoppingFromEvent();
    expect(kitchen.getPendingShoppingCount()).toBe(2);
    await kitchen.addPantryStaple("红薯淀粉");
    expect(kitchen.getPendingShoppingCount()).toBe(1);
    expect(kitchen.getGroupedShopping()[0].items[0].standardName).toBe("玉米淀粉");
    await kitchen.addPantryStaple("土豆淀粉");
    await kitchen.removePantryStaple("红薯淀粉");
    expect(kitchen.getPendingShoppingCount()).toBe(1);
    await kitchen.removePantryStaple("土豆淀粉");
    expect(kitchen.getPendingShoppingCount()).toBe(2);
    await kitchen.putAwayShopping(["shop-淀粉"], { destination: "pantry", starchType: "玉米淀粉" });
    expect(kitchen.getPendingShoppingCount()).toBe(0);
    expect(useKitchenStore.getState().pantryStaples).toEqual(["玉米淀粉"]);
    kitchen.addManualShoppingItem("淀粉 1包");
    await kitchen.addPantryStaple("红薯淀粉");
    kitchen.rebuildShoppingFromEvent();
    await kitchen.loadCached();
    expect(kitchen.getPendingShoppingCount()).toBe(1);
    expect(kitchen.buildShoppingShareText()).toContain("淀粉 1包");
  });

  it("shallow-merges coalesced offline PATCH mutations on kitchen:settings and keeps enterInvite zero-trust", async () => {
    storage.setAuthToken("ths_owner_token");
    const failFetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    globalThis.fetch = failFetch as unknown as typeof fetch;

    await apiRepository.patchKitchenSettings({ pantryStaples: ["食盐", "生抽"] });
    await apiRepository.flushQueue();
    await apiRepository.patchKitchenSettings({ friendTaboos: ["小明：不吃葱"] });
    await apiRepository.flushQueue();

    const queued = await storage.getSyncQueue();
    expect(queued).toHaveLength(1);
    expect(queued[0].body).toEqual({
      pantryStaples: ["食盐", "生抽"],
      friendTaboos: ["小明：不吃葱"],
    });

    // Zero-trust enterInvite must NOT attach Authorization header even when owner token is stored
    const inviteFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, recipes: [], tags: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = inviteFetch as unknown as typeof fetch;

    await apiRepository.enterInvite("inv_public_token", "evt-1");
    const headers = inviteFetch.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers?.Authorization).toBeUndefined();
    expect(headers["X-Invite-Token"]).toBe("inv_public_token");
    expect(inviteFetch.mock.calls[0][0]).not.toContain("inv_public_token");
  });

  it("keeps pantry additions through a rebuild and leaves non-food purchases checked", async () => {
    const recipe = makeSampleRecipe();
    const event = makeSampleEvent(recipe.id);
    useRecipeStore.setState({ recipes: [recipe], loaded: true });
    useKitchenStore.setState({ events: [event], pantryStaples: [] });
    const kitchen = useKitchenStore.getState();
    kitchen.rebuildShoppingFromEvent(event.id);
    kitchen.addManualShoppingItem("厨房纸");
    const find = (name: string) => useKitchenStore.getState().shoppingItems.find(i => i.standardName === name)!;
    kitchen.toggleShoppingCheck(find("厨房纸").id);
    const moved = await kitchen.putAwayShopping([find("生抽").id, find("厨房纸").id], { destination: "pantry" });
    expect(moved).toEqual({ addedCount: 1, skippedMisc: 1 });
    expect(find("厨房纸").checked).toBe(true);
    expect(find("生抽")).toBeUndefined();
    expect((await storage.getKitchenSnapshot())?.pantryStaples).toEqual(["生抽"]);
    kitchen.rebuildShoppingFromEvent(event.id);
    expect(find("生抽").isStaple).toBe(true);
    expect(find("牛腩").isStaple).toBe(false);
  });

  it("replays offline purchases, transfers and fridge edits in order with a stable id", async () => {
    storage.setAuthToken("ths_owner_token");
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    const kitchen = useKitchenStore.getState();
    kitchen.addManualShoppingItem("牛腩 300g");
    await apiRepository.flushQueue();
    const item = useKitchenStore.getState().shoppingItems[0];
    await kitchen.putAwayShopping([item.id], { destination: "fridge", zone: "冷冻" });
    const stock = useKitchenStore.getState().fridgeItems[0];
    expect(stock).toMatchObject({ standardName: "牛腩", quantity: 300, unit: "g", zone: "冷冻" });
    kitchen.toggleFridgeUrgent(stock.id);
    kitchen.upsertShoppingItem({ ...item, totalAmount: 200, displayAmount: "200g" });
    await kitchen.putAwayShopping([item.id], { destination: "fridge" });
    await apiRepository.flushQueue();
    expect(useKitchenStore.getState().fridgeItems).toEqual([
      expect.objectContaining({ id: stock.id, quantity: 500, note: "500g", urgent: true, zone: "冷冻" }),
    ]);
    const queue = await storage.getSyncQueue();
    expect(queue.map(entry => entry.path)).toEqual([
      `/kitchen/shopping/${item.id}`, "/kitchen/shopping/put-away", `/kitchen/fridge/${stock.id}`,
      `/kitchen/shopping/${item.id}`, "/kitchen/shopping/put-away",
    ]);
    expect(queue[0].body).toMatchObject({ totalAmount: 300 });
    expect(queue[1].body).toMatchObject({ fridgeIds: { 牛腩: stock.id } });
    const online = vi.fn().mockImplementation(async () => Response.json({ ok: true }));
    globalThis.fetch = online;
    await apiRepository.flushQueue();
    expect(online.mock.calls.map(([url]) => url)).toEqual(queue.map(entry => "/api" + entry.path));
    expect(await storage.getSyncQueue()).toHaveLength(0);
  });

  it("adds to a legacy amount-only note and keeps mixed units separate", async () => {
    const kitchen = useKitchenStore.getState();
    useKitchenStore.setState({
      fridgeItems: [{ id: "old", standardName: "鸡蛋", category: "肉禽蛋", note: "3个", zone: "冷藏" }],
    });
    for (const amount of ["2个", "1盒"]) {
      kitchen.addManualShoppingItem("鸡蛋 " + amount);
      await kitchen.putAwayShopping([useKitchenStore.getState().shoppingItems[0].id], { destination: "fridge" });
    }
    expect(useKitchenStore.getState().fridgeItems).toEqual([
      expect.objectContaining({ id: "old", note: "5个 + 1盒", quantity: null, zone: "冷藏" }),
    ]);
  });

  it("keeps the shopping row and edited amount if the server rejects storage", async () => {
    const kitchen = useKitchenStore.getState();
    kitchen.addManualShoppingItem("牛腩 300g");
    const item = useKitchenStore.getState().shoppingItems[0];
    kitchen.updateShoppingItem(item.id, { displayAmount: "2盒" });
    storage.setAuthToken("ths_owner_token");
    globalThis.fetch = vi.fn().mockResolvedValue(Response.json({ message: "入库失败" }, { status: 409 }));
    await expect(kitchen.putAwayShopping([item.id], { destination: "fridge" })).rejects.toThrow("入库失败");
    expect(useKitchenStore.getState().shoppingItems[0]).toMatchObject({ totalAmount: 2, unit: "盒" });
    expect(useKitchenStore.getState().fridgeItems).toHaveLength(0);
    expect(await storage.getSyncQueue()).toHaveLength(0);
  });

  it("supports kitchen shopping rebuild, offline restock fallback, and recipe timer toggling", async () => {
    const recipe = makeSampleRecipe();
    const evt = makeSampleEvent(recipe.id);
    useRecipeStore.setState({ recipes: [recipe], loaded: true });
    useKitchenStore.setState({ events: [evt], activeEventId: evt.id });

    useKitchenStore.getState().rebuildShoppingFromEvent(evt.id);
    const items = useKitchenStore.getState().shoppingItems.filter((i) => !i.isStaple);
    expect(items.length).toBeGreaterThan(0);

    // Check first item and restock (offline local path since no auth token set)
    useKitchenStore.getState().toggleShoppingCheck(items[0].id);
    const res = await useKitchenStore.getState().restockCheckedToFridge();
    expect(res.addedCount).toBe(1);
    expect(useKitchenStore.getState().fridgeItems.length).toBe(1);

    // Timer store tapRecipeTimeTag
    await useTimerStore.getState().tapRecipeTimeTag({
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      stepNo: 1,
      segKey: "s1-tm-0",
      label: "5分钟",
      seconds: 300,
    });
    const activeTimer = useTimerStore.getState().getTimer(recipe.id, "s1-tm-0");
    expect(activeTimer?.remainingSec).toBe(300);
    expect(formatClock(300)).toBe("05:00");
    useTimerStore.getState().togglePause(activeTimer!.key);
    expect(useTimerStore.getState().getTimer(recipe.id, "s1-tm-0")?.paused).toBe(true);
  });
});

describe("Phase 4 Kitchen & Settings Pages SSR Rendering", () => {
  beforeEach(() => {
    setAuthedOwner();
    const recipe = makeSampleRecipe({ spiceLevel: 2 });
    const evt = makeSampleEvent(recipe.id);
    useRecipeStore.setState({
      recipes: [recipe],
      managedTags: ["🐮 牛肉", "🥣 汤羹"],
      loaded: true,
    });
    useKitchenStore.setState({
      events: [evt],
      activeEventId: evt.id,
      fridgeItems: [
        {
          id: "fr-1",
          standardName: "牛腩",
          category: "肉禽蛋",
          zone: "冷冻",
          urgent: true,
          quantity: null,
          unit: null,
          note: "600g",
        },
      ],
      shoppingItems: [
        {
          id: "shop-radish",
          standardName: "白萝卜",
          category: "蔬果区",
          totalAmount: 2,
          unit: "根",
          displayAmount: "2根",
          sources: ["广式柱侯酱焖牛腩×2"],
          isStaple: false,
          isManual: false,
          nonStockable: false,
          checked: false,
        },
      ],
    });
    useAuthStore.setState({ friendTaboos: ["小红：不吃牛肉"] });
  });

  it("renders /recipes with semantic <search> and stretched-link <article> cards", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/recipes"] },
        React.createElement(AppRoutes),
      ),
    );
    expect(html).toContain("<search");
    expect(html).toContain("card-stretched");
    expect(html).toContain("card-link");
    expect(html).toContain("广式柱侯酱焖牛腩");
    expect(html).toContain('title="中辣"');
  });

  it("restores the selected spice level when editing and leaves new recipes unrated", () => {
    const renderEditor = (url: string) => renderToStaticMarkup(
      React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(AppRoutes)),
    );
    const spiceInputs = (html: string) => html.match(/<input[^>]*name="spiceLevel"[^>]*>/g) ?? [];
    const edit = renderEditor("/recipes/rec-brisket/edit");
    const options = spiceInputs(edit);
    expect(options).toHaveLength(3);
    expect(options.filter((input) => input.includes("checked="))).toEqual([expect.stringContaining('value="2"')]);
    expect(edit).toContain('aria-label="清除辣度"');
    expect(spiceInputs(renderEditor("/recipes/new")).join("")).not.toContain("checked=");
  });

  it("renders /recipes/:id detail countertop and chromeless /recipes/:id/cook dark mode", () => {
    const detailHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/recipes/rec-brisket"] },
        React.createElement(AppRoutes),
      ),
    );
    expect(detailHtml).toContain("广式柱侯酱焖牛腩");
    expect(detailHtml).toContain('title="中辣"');
    expect(detailHtml).toContain("用料（2 碗）");
    expect(detailHtml).toContain("time-chip");
    expect(detailHtml).toContain("大火转小火");
    expect(detailHtml).toContain("开始跟做");

    const cookHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/recipes/rec-brisket/cook"] },
        React.createElement(AppRoutes),
      ),
    );
    expect(cookHtml).toContain("cook-theme");
    expect(cookHtml).toContain("出锅完成");
    expect(cookHtml).not.toContain('aria-label="主导航"');
  });

  it("shows spice, portions and diners but keeps notes and prep bowls private", () => {
    const recipe = makeSampleRecipe({ spiceLevel: 2 });
    const dish = makeSampleEvent(recipe.id).orderedDishes[0];
    const html = renderToStaticMarkup(
      React.createElement(OrderedDishList, {
        recipes: [recipe],
        dishes: [{ ...dish, orderedBy: "小林、阿明、主理人" }],
      }),
    );
    expect(html).toContain(recipe.title);
    expect(html).toContain("中辣");
    expect(html).toContain("2 份");
    expect(html).toContain("小林、阿明、李娃点的");
    expect(html).not.toContain("少放点油");
    expect(html).not.toContain("碗备菜");
    const empty = renderToStaticMarkup(
      React.createElement(OrderedDishList, { recipes: [recipe], dishes: [] }),
    );
    expect(empty).toContain("还没有点菜");
    expect(empty).not.toContain(recipe.title);
  });

  it("renders /events with Mint Hero Band and taboo conflict alert, plus /events/match and /tags", () => {
    const eventsHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/events"] },
        React.createElement(AppRoutes),
      ),
    );
    expect(eventsHtml).toContain("周六老友小聚");
    expect(eventsHtml).toContain("李娃点的");
    expect(eventsHtml).not.toContain("主理人");
    expect(eventsHtml).toContain("碰到了朋友的忌口");
    expect(eventsHtml).toContain("生成买菜清单");
    expect(eventsHtml).toContain("去选菜");
    expect(eventsHtml).toContain('title="中辣"');

    const matchHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/events/match"] },
        React.createElement(AppRoutes),
      ),
    );
    expect(matchHtml).toContain("选菜");
    expect(matchHtml).toContain("选好了，回聚餐");
    expect(matchHtml).not.toContain("已点菜单");
    expect(matchHtml).toContain('title="中辣"');
    expect(matchHtml).not.toContain("碗备菜");
    expect(matchHtml).not.toContain("只用调料");

    const tagsHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/tags"] },
        React.createElement(AppRoutes),
      ),
    );
    expect(tagsHtml).toContain("新建分类");
    expect(tagsHtml).toContain("🐮 牛肉");
  });

  it("renders /kitchen?tab=shopping and /kitchen?tab=fridge plus unified /settings", () => {
    const shopHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/kitchen?tab=shopping"] },
        React.createElement(AppRoutes),
      ),
    );
    expect(shopHtml).toContain("白萝卜");
    expect(shopHtml).toContain("家里的调料");

    const fridgeHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/kitchen?tab=fridge"] },
        React.createElement(AppRoutes),
      ),
    );
    expect(fridgeHtml).toContain("冷冻");
    expect(fridgeHtml).toContain("牛腩");
    expect(fridgeHtml).toContain("用冰箱里的能做");

    const settingsHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/settings"] },
        React.createElement(AppRoutes),
      ),
    );
    expect(settingsHtml).toContain("外观与效率");
    expect(settingsHtml).toContain("清空示例数据");
    expect(settingsHtml).toContain("恢复示例数据");
    expect(settingsHtml).toContain("厨房偏好与邀约链接");
    expect(settingsHtml).toContain("全站备份与导出");
    expect(settingsHtml).toContain("账号与云端同步");
    expect(settingsHtml).toContain("客户端版本与更新");
  });

  it("calls /space/demo/clear and /space/demo/restore via authStore and hydrates all stores", async () => {
    storage.setAuthToken("ths_owner_token");
    const mockSnap = (withDemo: boolean) => ({
      ok: true,
      authenticated: true,
      role: "owner",
      user: { id: "usr-1", username: "owner", role: "owner" },
      authType: "session",
      plannerInitialized: true,
      plannerLists: withDemo
        ? [{ id: "life", name: "生活", emoji: "🌿", pastel: "mint", sections: [] }]
        : [],
      plannerTasks: withDemo
        ? [
            {
              id: "t-demo-prep",
              title: "筹备聚餐",
              list: "life",
              section: null,
              date: "2026-12-16",
              endDate: null,
              time: null,
              dur: 60,
              pri: 2,
              tags: [],
              notes: "",
              items: [],
              done: false,
              doneAt: null,
              created: "2026-12-16",
              order: 0,
            },
          ]
        : [],
      plannerHabits: [],
      recipes: withDemo ? [makeSampleRecipe()] : [],
      tags: ["🐮 牛肉"],
      recipeTags: ["🐮 牛肉"],
      events: withDemo ? [makeSampleEvent()] : [],
      activeEventId: withDemo ? "evt-1" : "",
      fridgeItems: [],
      shoppingItems: [],
      kitchenSettings: {
        activeEventId: withDemo ? "evt-1" : "",
        pantryStaples: ["食盐"],
        aisleCategories: ["蔬果区"],
        ingredientZoneMap: {},
        quickMiscItems: ["水"],
        quickFridgePicks: {},
        friendTaboos: [],
      },
      pantryStaples: ["食盐"],
      aisleCategories: ["蔬果区"],
      ingredientZoneMap: {},
      quickMiscItems: ["水"],
      quickFridgePicks: {},
      friendTaboos: [],
    });

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const isRestore = String(url).includes("/space/demo/restore");
      return Promise.resolve(
        new Response(JSON.stringify(mockSnap(isRestore)), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    }) as unknown as typeof fetch;

    const clearedOk = await useAuthStore.getState().clearDemoData("all");
    expect(clearedOk).toBe(true);
    expect(useRecipeStore.getState().recipes).toHaveLength(0);
    expect(usePlannerStore.getState().tasks).toHaveLength(0);

    const restoredOk = await useAuthStore.getState().restoreDemoData("all");
    expect(restoredOk).toBe(true);
    expect(useRecipeStore.getState().recipes).toHaveLength(1);
    expect(usePlannerStore.getState().tasks).toHaveLength(1);
  });

  it("renders zero-trust <InvitePage /> without TheoRail or planner chrome", () => {
    const inviteHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/invite?eventId=evt-1&token=inv_test"] },
        React.createElement(InvitePage),
      ),
    );
    expect(inviteHtml).toContain("李娃私厨");
    expect(inviteHtml).not.toContain('aria-label="主导航"');
  });
});

describe("shopping and backup regressions", () => {
  it("corrects old produce defaults when aggregating and keeps custom aisles", () => {
    const items = ["火腿 10克", "干贝 15克"];
    const bowls = [{ id: "b1", name: "配料", items }];
    const recipe = makeSampleRecipe({
      ingredientBowls: bowls,
      ingredients: deriveIngredientsFromBowls(bowls).map(i => ({ ...i, category: "蔬果区" })),
    });
    const rows = aggregateShoppingList([{ recipe, portions: 2 }], [], []);
    expect(rows.map(i => [i.standardName, i.category, i.displayAmount])).toEqual([
      ["火腿", "肉禽蛋", "20克"], ["干贝", "水产区", "30克"],
    ]);
    expect(classifyShoppingMisc("金华火腿").category).toBe("肉禽蛋");
    expect(classifyShoppingMisc("瑶柱").category).toBe("水产区");
    expect(classifyShoppingMisc("未识别商品").category).toBe("酒水零食其他");
    useRecipeStore.setState({ recipes: [recipe] });
    useKitchenStore.setState({ events: [makeSampleEvent()], ingredientZoneMap: { 干贝: "干货" } });
    useKitchenStore.getState().rebuildShoppingFromEvent();
    expect(useKitchenStore.getState().shoppingItems.find(i => i.standardName === "干贝")?.category).toBe("干货");
  });

  it("requires a duplicate decision and never sums incompatible quantities", () => {
    const { addManualShoppingItem } = useKitchenStore.getState();
    const row = () => useKitchenStore.getState().shoppingItems[0];
    expect(addManualShoppingItem("火腿 20克")).toBe(true);
    const id = row().id;
    expect(addManualShoppingItem("火腿 5克")).toBe(false);
    expect(row().displayAmount).toBe("20克");
    expect(addManualShoppingItem("火腿 5克", "append")).toBe(true);
    expect(row()).toMatchObject({ id, totalAmount: 25, displayAmount: "25克" });
    expect(addManualShoppingItem("火腿 1包", "append")).toBe(false);
    expect(row().displayAmount).toBe("25克");
    expect(addManualShoppingItem("火腿 1包", "replace")).toBe(true);
    expect(row()).toMatchObject({ id, totalAmount: 1, displayAmount: "1包" });
    expect(useKitchenStore.getState().shoppingItems).toHaveLength(1);
  });

  it("retains recipe portions and step metadata during backup normalization", () => {
    const recipe = makeSampleRecipe({ baseServings: 3, cookMinutes: 35, sortOrder: 7 });
    recipe.steps[0].imageFileId = "photo";
    const parsed = parseBackupPayload(JSON.stringify([recipe]));
    expect(parsed.recipes[0]).toMatchObject({ baseServings: 3, cookMinutes: 35, sortOrder: 7 });
    expect(parsed.recipes[0].steps[0]).toMatchObject(recipe.steps[0]);
  });

  it("neither confirms sync nor imports over unsent changes", async () => {
    setAuthedOwner();
    storage.setAuthToken("local-test");
    const offline = vi.fn().mockRejectedValue(new TypeError("offline"));
    globalThis.fetch = offline;
    useKitchenStore.getState().addManualShoppingItem("干贝 15克");
    await vi.waitFor(() => expect(apiRepository.getSyncState().status).toBe("offline"));
    expect(await useAuthStore.getState().refreshSnapshot("已完成云端同步")).toBe(false);
    expect(useToastStore.getState().toasts.map(t => t.message)).toEqual(["仍有 1 项变更未同步，请稍后重试"]);
    await expect(apiRepository.importBackup({ ok: true, recipes: [] })).rejects.toThrow("未成功同步");
    expect(offline.mock.calls.every(([url]) => !url.includes("/space/"))).toBe(true);
    expect(apiRepository.getSyncState().pendingCount).toBe(1);
  });
});
