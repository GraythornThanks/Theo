import { useSyncExternalStore } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiRepository } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";
import { resolvePublicOrigin } from "@/adapters/updater";
import { aggregateShoppingList } from "@/core/kitchen/aggregator";
import {
  AISLE_ORDER,
  classifyShoppingMisc,
  DEFAULT_PANTRY_STAPLES,
  inferDefaultStorageZone,
  isNonStockableMisc,
  normalizeIngredient,
  QUICK_FRIDGE_PICKS,
  QUICK_SHOPPING_MISC,
} from "@/core/kitchen/dict/ingredients";
import { matchRecipesByFridge, type RecipeMatchResult } from "@/core/kitchen/matcher";
import { refreshStarchItems, starchName } from "@/core/kitchen/pantry";
import { parseFreeIngredientLine } from "@/core/kitchen/parser";
import { canStock, putInFridge, shoppingAmount, suggestedZone } from "@/core/kitchen/putAway";
import { createTabooChecker, type TabooConflict } from "@/core/kitchen/taboo";
import { uid } from "@/lib/dates";
import type {
  EventStatus,
  FridgeItem,
  KitchenSnapshotCache,
  MealEvent,
  OrderedDish,
  PutAwayShopping,
  PutAwayTarget,
  ShoppingItem,
  SpaceSnapshotPayload,
  StorageZone,
} from "@/types/kitchen";
import { useAuthStore } from "./authStore";
import { useRecipeStore } from "./recipeStore";

function formatTodayOffset(daysOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export interface ActiveEventTabooItem {
  recipeId: string;
  recipeTitle: string;
  hits: TabooConflict[];
}

interface KitchenStoreState {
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

  // Hydration & cache
  hydrateFromSnapshot: (payload: SpaceSnapshotPayload) => void;
  loadCached: () => Promise<boolean>;
  resetStore: () => void;

  // Derived & badge selectors
  getActiveEvent: () => MealEvent | null;
  getActiveOrderedCount: () => number;
  getPendingShoppingCount: () => number;
  getUrgentFridgeCount: () => number;
  getActiveEventTabooSummary: () => ActiveEventTabooItem[];
  getFridgeMatches: () => RecipeMatchResult[];
  getGroupedShopping: () => Array<{ category: string; items: ShoppingItem[] }>;
  shareEvent: (eventId: string, withText: boolean) => Promise<string>;
  revokeEventInvite: (eventId: string) => Promise<void>;
  buildShoppingShareText: () => string;

  // Events
  selectEvent: (id: string) => Promise<void>;
  setActiveEventId: (eventId: string) => void;
  createEvent: (input: {
    title: string;
    mealDate?: string;
    headcount?: number;
  }) => Promise<MealEvent>;
  upsertEvent: (event: MealEvent) => void;
  updateEventMeta: (
    id: string,
    patch: { title?: string; mealDate?: string; headcount?: number },
  ) => Promise<void>;
  setEventStatus: (id: string, status: EventStatus) => Promise<void>;
  cloneEventAsNew: (id: string) => Promise<MealEvent | null>;
  deleteEvent: (eventId: string) => void;
  addDishToEvent: (
    recipeId: string,
    orderedBy?: string,
    note?: string,
  ) => Promise<"added" | "exists" | "locked">;
  toggleDishInActiveEvent: (
    recipeId: string,
    orderedBy?: string,
  ) => Promise<"added" | "removed" | "locked">;
  adjustDishPortions: (recipeId: string, delta: number) => Promise<void>;
  updateDishOrderInfo: (
    recipeId: string,
    patch: { orderedBy?: string; note?: string },
  ) => Promise<void>;
  reorderOrderedDishes: (nextDishes: OrderedDish[]) => Promise<void>;
  removeDishFromEvent: (recipeId: string) => Promise<void>;
  applySyncedEvent: (event: MealEvent) => void;

  // Shopping
  upsertShoppingItem: (item: ShoppingItem) => void;
  deleteShoppingItem: (itemId: string) => void;
  rebuildShoppingFromEvent: (eventId?: string) => void;
  addManualShoppingItem: (input: string, preferredCategory?: string) => boolean;
  addMissingIngredientsToShopping: (names: string[], recipeTitle: string) => number;
  promoteStapleToBuy: (id: string) => void;
  demoteToStaple: (id: string) => void;
  toggleShoppingCheck: (id: string) => void;
  updateShoppingItem: (
    id: string,
    patch: { standardName?: string; displayAmount?: string; category?: string },
  ) => void;
  adjustShoppingItemAmount: (id: string, delta: number) => void;
  removeShoppingItem: (id: string) => void;
  clearShoppingCategory: (category: string) => number;
  clearCheckedShoppingItems: () => void;
  clearAllShoppingItems: () => void;
  putAwayShopping: (
    itemIds: string[], target: PutAwayTarget,
  ) => Promise<{ addedCount: number; skippedMisc: number }>;
  restockCheckedToFridge: () => Promise<{ addedCount: number; skippedMisc: number }>;

  // Fridge
  upsertFridgeItem: (item: FridgeItem) => void;
  deleteFridgeItem: (itemId: string) => void;
  addQuickFridgeItem: (input: string, zone?: StorageZone) => boolean;
  toggleQuickFridgeChip: (name: string, zone: StorageZone) => "added" | "removed";
  toggleFridgeUrgent: (id: string) => void;
  updateFridgeItemMeta: (id: string, patch: { zone?: StorageZone; note?: string }) => void;
  removeFridgeItem: (id: string) => void;

  // Settings
  addPantryStaple: (name: string) => Promise<boolean>;
  removePantryStaple: (name: string) => Promise<void>;
  addQuickMiscOption: (name: string) => Promise<boolean>;
  removeQuickMiscOption: (name: string) => Promise<void>;
  renameQuickMiscOption: (oldName: string, nextName: string) => Promise<boolean>;
  addQuickFridgePick: (zone: StorageZone, name: string) => Promise<boolean>;
  removeQuickFridgePick: (zone: StorageZone, name: string) => Promise<void>;
  renameQuickFridgePick: (
    zone: StorageZone,
    oldName: string,
    nextName: string,
  ) => Promise<boolean>;
  addAisleCategory: (name: string) => Promise<boolean>;
  renameAisleCategory: (oldName: string, nextName: string) => Promise<boolean>;
  removeAisleCategory: (name: string) => Promise<boolean>;
  reorderAisleCategories: (nextOrder: string[]) => Promise<void>;
  setIngredientZone: (ingredientName: string, zoneName: string) => Promise<void>;
  removeIngredientZone: (ingredientName: string) => Promise<void>;
  setFriendTaboos: (taboos: string[]) => void;

  // Backup import helper
  replaceImportedKitchenData: (data: {
    events?: MealEvent[];
    fridgeItems?: FridgeItem[];
    shoppingItems?: ShoppingItem[];
    pantryStaples?: string[];
    aisleCategories?: string[];
    ingredientZoneMap?: Record<string, string>;
    quickMiscItems?: string[];
    quickFridgePicks?: Record<string, string[]>;
    friendTaboos?: string[];
  }) => Promise<void>;
}

function defaultQuickFridgePicks(): Record<StorageZone, string[]> {
  return {
    冷藏: [...QUICK_FRIDGE_PICKS["冷藏"]],
    冷冻: [...QUICK_FRIDGE_PICKS["冷冻"]],
    常温: [...QUICK_FRIDGE_PICKS["常温"]],
  };
}

function persistKitchenCache(state: KitchenStoreState): void {
  const recipeState = useRecipeStore.getState();
  const snap: KitchenSnapshotCache = {
    recipes: recipeState.recipes,
    tags: recipeState.managedTags,
    events: state.events,
    activeEventId: state.activeEventId,
    fridgeItems: state.fridgeItems,
    shoppingItems: state.shoppingItems,
    pantryStaples: state.pantryStaples,
    aisleCategories: state.aisleCategories,
    ingredientZoneMap: state.ingredientZoneMap,
    quickMiscItems: state.quickMiscItems,
    quickFridgePicks: state.quickFridgePicks,
    friendTaboos: state.friendTaboos,
    cachedAt: new Date().toISOString(),
  };
  void storage.setKitchenSnapshot(snap);
}

function applyPantryChange(pantryStaples: string[], items: ShoppingItem[]) {
  return { pantryStaples, shoppingItems: refreshStarchItems(items, pantryStaples) };
}

type UseBoundClientStore<T> = {
  (): T;
  <U>(selector: (state: T) => U): U;
} & StoreApi<T>;

const kitchenStoreApi = createStore<KitchenStoreState>((set, get) => ({
  events: [],
  activeEventId: "",
  fridgeItems: [],
  shoppingItems: [],
  pantryStaples: [...DEFAULT_PANTRY_STAPLES],
  aisleCategories: [...AISLE_ORDER],
  ingredientZoneMap: {},
  quickMiscItems: [...QUICK_SHOPPING_MISC],
  quickFridgePicks: defaultQuickFridgePicks(),
  friendTaboos: [],

  hydrateFromSnapshot: (payload) => {
    const events = Array.isArray(payload.events) ? payload.events : [];
    const rawActiveId = payload.activeEventId ?? payload.kitchenSettings?.activeEventId ?? "";
    const activeEventId =
      rawActiveId && events.some((e) => e.id === rawActiveId)
        ? rawActiveId
        : (events.find((e) => e.status === "open")?.id ??
          events.find((e) => e.status !== "done")?.id ??
          events[0]?.id ??
          "");

    const pantryStaples = payload.pantryStaples ?? payload.kitchenSettings?.pantryStaples ?? [...DEFAULT_PANTRY_STAPLES];
    const incomingAisles = payload.aisleCategories ?? payload.kitchenSettings?.aisleCategories;
    const incomingMisc = payload.quickMiscItems ?? payload.kitchenSettings?.quickMiscItems;
    const incomingPicks = payload.quickFridgePicks ?? payload.kitchenSettings?.quickFridgePicks;

    const next = {
      events,
      activeEventId,
      fridgeItems: Array.isArray(payload.fridgeItems) ? payload.fridgeItems : [],
      shoppingItems: refreshStarchItems(Array.isArray(payload.shoppingItems) ? payload.shoppingItems : [], pantryStaples),
      pantryStaples,
      aisleCategories:
        incomingAisles && incomingAisles.length > 0 ? incomingAisles : [...AISLE_ORDER],
      ingredientZoneMap:
        payload.ingredientZoneMap ?? payload.kitchenSettings?.ingredientZoneMap ?? {},
      quickMiscItems:
        incomingMisc && incomingMisc.length > 0 ? incomingMisc : [...QUICK_SHOPPING_MISC],
      quickFridgePicks:
        incomingPicks && Object.keys(incomingPicks).length > 0
          ? incomingPicks
          : defaultQuickFridgePicks(),
      friendTaboos: payload.friendTaboos ?? payload.kitchenSettings?.friendTaboos ?? [],
    };
    set(next);
    persistKitchenCache({ ...get(), ...next });
  },

  loadCached: async () => {
    const cached = await storage.getKitchenSnapshot();
    if (!cached) return false;
    const pantryStaples = cached.pantryStaples ?? [...DEFAULT_PANTRY_STAPLES];
    set({
      events: cached.events ?? [],
      activeEventId: cached.activeEventId ?? "",
      fridgeItems: cached.fridgeItems ?? [],
      shoppingItems: refreshStarchItems(cached.shoppingItems ?? [], pantryStaples),
      pantryStaples,
      aisleCategories: cached.aisleCategories?.length ? cached.aisleCategories : [...AISLE_ORDER],
      ingredientZoneMap: cached.ingredientZoneMap ?? {},
      quickMiscItems:
        cached.quickMiscItems?.length ? cached.quickMiscItems : [...QUICK_SHOPPING_MISC],
      quickFridgePicks:
        cached.quickFridgePicks && Object.keys(cached.quickFridgePicks).length > 0
          ? cached.quickFridgePicks
          : defaultQuickFridgePicks(),
      friendTaboos: cached.friendTaboos ?? [],
    });
    if (Array.isArray(cached.recipes)) {
      useRecipeStore.setState({
        recipes: cached.recipes,
        managedTags: cached.tags?.length ? cached.tags : useRecipeStore.getState().managedTags,
        loaded: true,
      });
    }
    return true;
  },

  resetStore: () =>
    set({
      events: [],
      activeEventId: "",
      fridgeItems: [],
      shoppingItems: [],
      pantryStaples: [...DEFAULT_PANTRY_STAPLES],
      aisleCategories: [...AISLE_ORDER],
      ingredientZoneMap: {},
      quickMiscItems: [...QUICK_SHOPPING_MISC],
      quickFridgePicks: defaultQuickFridgePicks(),
      friendTaboos: [],
    }),

  // ── Derived selectors ──────────────────────────────────────────────────────

  getActiveEvent: () => {
    const { events, activeEventId } = get();
    if (!events.length) return null;
    if (activeEventId) {
      const found = events.find((e) => e.id === activeEventId);
      if (found) return found;
    }
    return events.find((e) => e.status !== "done") ?? events[0] ?? null;
  },

  getActiveOrderedCount: () => {
    const active = get().getActiveEvent();
    return active?.orderedDishes?.length ?? 0;
  },

  getPendingShoppingCount: () => {
    return get().shoppingItems.filter((item) => !item.checked && !item.isStaple).length;
  },

  getUrgentFridgeCount: () => {
    return get().fridgeItems.filter((item) => Boolean(item.urgent)).length;
  },

  getActiveEventTabooSummary: () => {
    const evt = get().getActiveEvent();
    if (!evt) return [];
    const savedTaboos =
      useAuthStore.getState().friendTaboos.length > 0
        ? useAuthStore.getState().friendTaboos
        : get().friendTaboos;
    const taboos = [...savedTaboos, ...(evt.guestTaboos || [])];
    if (taboos.length === 0) return [];
    const checkTaboos = createTabooChecker(taboos);
    const recipes = useRecipeStore.getState().recipes;
    const out: ActiveEventTabooItem[] = [];
    for (const d of evt.orderedDishes) {
      const r = recipes.find((item) => item.id === d.recipeId);
      if (!r) continue;
      const hits = checkTaboos(r);
      if (hits.length > 0) {
        out.push({ recipeId: r.id, recipeTitle: r.title, hits });
      }
    }
    return out;
  },

  getFridgeMatches: () => {
    const completed = useRecipeStore.getState().getCompletedRecipes();
    return matchRecipesByFridge(completed, get().fridgeItems, get().pantryStaples);
  },

  getGroupedShopping: () => {
    const { shoppingItems, aisleCategories, ingredientZoneMap } = get();
    const active = shoppingItems.filter((i) => !i.isStaple);
    const buckets = new Map<string, ShoppingItem[]>();
    const cats = aisleCategories.length > 0 ? aisleCategories : [...AISLE_ORDER];
    for (const cat of cats) {
      buckets.set(cat, []);
    }

    for (const item of active) {
      const targetCat = ingredientZoneMap[item.standardName] || item.category || "酒水零食其他";
      if (!buckets.has(targetCat)) {
        buckets.set(targetCat, []);
      }
      buckets.get(targetCat)!.push(item);
    }

    return Array.from(buckets.entries())
      .filter(([, list]) => list.length > 0)
      .map(([category, items]) => ({
        category,
        items: [...items].sort((a, b) => Number(a.checked) - Number(b.checked)),
      }));
  },

  shareEvent: async (eventId, withText) => {
    const origin = resolvePublicOrigin();
    if (!origin) throw new Error("请先设置可访问的服务地址");
    const { inviteToken } = await apiRepository.shareEvent(eventId);
    const event = get().events.find((e) => e.id === eventId);
    if (!event) throw new Error("聚餐已删除");
    get().applySyncedEvent({ ...event, inviteActive: true });
    const params = new URLSearchParams({ eventId, token: inviteToken });
    const url = `${origin}/invite?${params}`;
    return withText
      ? `李娃请你点菜｜${event.title}（${event.mealDate} ${event.mealSlot}）\n无需登录，点开链接选菜、附议或报忌口。\n${url}`
      : url;
  },

  revokeEventInvite: async (eventId) => {
    await apiRepository.revokeEventInvite(eventId);
    const event = get().events.find((e) => e.id === eventId);
    if (event) get().applySyncedEvent({ ...event, inviteActive: false });
  },

  buildShoppingShareText: () => {
    const groups = get().getGroupedShopping();
    if (groups.length === 0) return "购物清单为空";
    const evt = get().getActiveEvent();
    const header = evt ? `🛒 Theo 买菜清单（${evt.title}）` : "🛒 Theo 买菜清单";
    const body = groups.map((g) => {
      const lines = g.items.map(
        (i) =>
          `${i.checked ? "✅" : "⬜"} ${i.standardName} ${i.displayAmount}${
            i.inFridgeHint ? `（${i.inFridgeHint}）` : ""
          }`,
      );
      return `【${g.category}】\n${lines.join("\n")}`;
    });
    return `${header}\n\n${body.join("\n\n")}`;
  },

  // ── Events ─────────────────────────────────────────────────────────────────

  selectEvent: async (id) => {
    get().setActiveEventId(id);
  },

  setActiveEventId: (activeEventId) => {
    set({ activeEventId });
    persistKitchenCache({ ...get(), activeEventId });
    if (storage.getAuthToken()) {
      void apiRepository.setActiveEvent(activeEventId);
    }
  },

  createEvent: async ({ title, mealDate, headcount }) => {
    const cleanTitle = title.trim() || "好友聚餐";
    const evt: MealEvent = {
      id: `evt-${Date.now().toString(36)}`,
      eventType: "gathering",
      title: cleanTitle,
      mealDate: mealDate || formatTodayOffset(1),
      mealSlot: "晚餐",
      headcount: Math.max(1, headcount || 4),
      status: "open",
      orderedDishes: [],
      createdAt: formatTodayOffset(0),
      updatedAt: new Date().toISOString(),
    };
    const nextEvents = [evt, ...get().events];
    set({ events: nextEvents, activeEventId: evt.id });
    persistKitchenCache({ ...get(), events: nextEvents, activeEventId: evt.id });
    if (storage.getAuthToken()) {
      await apiRepository.upsertEvent(evt);
      await apiRepository.setActiveEvent(evt.id);
    }
    return evt;
  },

  upsertEvent: (event) => {
    const exists = get().events.some((e) => e.id === event.id);
    const events = exists
      ? get().events.map((e) => (e.id === event.id ? event : e))
      : [event, ...get().events];
    set({ events });
    persistKitchenCache({ ...get(), events });
    if (storage.getAuthToken()) {
      void apiRepository.upsertEvent(event);
    }
  },

  updateEventMeta: async (id, patch) => {
    let updated: MealEvent | null = null;
    const events = get().events.map((e) => {
      if (e.id !== id) return e;
      updated = {
        ...e,
        ...(patch.title !== undefined ? { title: patch.title.trim() || e.title } : {}),
        ...(patch.mealDate !== undefined ? { mealDate: patch.mealDate } : {}),
        ...(patch.headcount !== undefined ? { headcount: Math.max(1, patch.headcount) } : {}),
        updatedAt: new Date().toISOString(),
      };
      return updated;
    });
    if (!updated) return;
    set({ events });
    persistKitchenCache({ ...get(), events });
    if (storage.getAuthToken()) {
      await apiRepository.upsertEvent(updated);
    }
  },

  setEventStatus: async (id, status) => {
    const existing = get().events.find((event) => event.id === id);
    if (!existing) return;
    if (storage.getAuthToken()) {
      const { event } = await apiRepository.changeEventStatus(id, status);
      get().applySyncedEvent(event);
      return;
    }
    get().applySyncedEvent({ ...existing, status, inviteActive: status !== "done" && existing.inviteActive });
  },

  cloneEventAsNew: async (id) => {
    const source = get().events.find((e) => e.id === id);
    if (!source) return null;
    const cloned: MealEvent = {
      ...source,
      inviteActive: false,
      guestTaboos: [],
      id: `evt-${Date.now().toString(36)}`,
      title: `${source.title}（复刻）`,
      mealDate: formatTodayOffset(1),
      status: "open",
      orderedDishes: source.orderedDishes.map((d) => ({ ...d })),
      createdAt: formatTodayOffset(0),
      updatedAt: new Date().toISOString(),
    };
    const nextEvents = [cloned, ...get().events];
    set({ events: nextEvents, activeEventId: cloned.id });
    persistKitchenCache({ ...get(), events: nextEvents, activeEventId: cloned.id });
    if (storage.getAuthToken()) {
      await apiRepository.upsertEvent(cloned);
      await apiRepository.setActiveEvent(cloned.id);
    }
    return cloned;
  },

  deleteEvent: (eventId) => {
    const events = get().events.filter((e) => e.id !== eventId);
    const activeEventId =
      get().activeEventId === eventId
        ? (events.find((e) => e.status !== "done")?.id ?? events[0]?.id ?? "")
        : get().activeEventId;
    set({ events, activeEventId });
    persistKitchenCache({ ...get(), events, activeEventId });
    if (storage.getAuthToken()) {
      void apiRepository.deleteEvent(eventId);
      if (activeEventId !== get().activeEventId) {
        void apiRepository.setActiveEvent(activeEventId);
      }
    }
  },

  addDishToEvent: async (recipeId, orderedBy = "主理人", note) => {
    let evt = get().getActiveEvent();
    if (!evt) {
      evt = await get().createEvent({ title: "本场聚餐" });
    }
    if (evt.status !== "open") return "locked";
    if (evt.orderedDishes.some((d) => d.recipeId === recipeId)) return "exists";

    const nextDishes: OrderedDish[] = [
      ...evt.orderedDishes,
      { recipeId, portions: 1, orderedBy, note: note?.trim() || undefined },
    ];
    const updated: MealEvent = {
      ...evt,
      orderedDishes: nextDishes,
      updatedAt: new Date().toISOString(),
    };
    get().upsertEvent(updated);
    return "added";
  },

  toggleDishInActiveEvent: async (recipeId, orderedBy = "主理人") => {
    let evt = get().getActiveEvent();
    if (!evt) {
      evt = await get().createEvent({ title: "本场聚餐" });
    }
    if (evt.status !== "open") return "locked";
    const exists = evt.orderedDishes.some((d) => d.recipeId === recipeId);
    const nextDishes = exists
      ? evt.orderedDishes.filter((d) => d.recipeId !== recipeId)
      : [...evt.orderedDishes, { recipeId, portions: 1, orderedBy }];
    const updated: MealEvent = {
      ...evt,
      orderedDishes: nextDishes,
      updatedAt: new Date().toISOString(),
    };
    get().upsertEvent(updated);
    return exists ? "removed" : "added";
  },

  adjustDishPortions: async (recipeId, delta) => {
    const evt = get().getActiveEvent();
    if (!evt || evt.status !== "open") return;
    const nextDishes = evt.orderedDishes.map((d) =>
      d.recipeId === recipeId
        ? { ...d, portions: Math.min(10, Math.max(1, (d.portions || 1) + delta)) }
        : d,
    );
    get().upsertEvent({ ...evt, orderedDishes: nextDishes, updatedAt: new Date().toISOString() });
  },

  updateDishOrderInfo: async (recipeId, patch) => {
    const evt = get().getActiveEvent();
    if (!evt || evt.status !== "open") return;
    const nextDishes = evt.orderedDishes.map((d) =>
      d.recipeId === recipeId
        ? {
            ...d,
            ...(patch.orderedBy !== undefined
              ? { orderedBy: patch.orderedBy.trim() || d.orderedBy }
              : {}),
            ...(patch.note !== undefined ? { note: patch.note.trim() || undefined } : {}),
          }
        : d,
    );
    get().upsertEvent({ ...evt, orderedDishes: nextDishes, updatedAt: new Date().toISOString() });
  },

  reorderOrderedDishes: async (nextDishes) => {
    const evt = get().getActiveEvent();
    if (!evt) return;
    get().upsertEvent({ ...evt, orderedDishes: nextDishes, updatedAt: new Date().toISOString() });
  },

  removeDishFromEvent: async (recipeId) => {
    const evt = get().getActiveEvent();
    if (!evt) return;
    const nextDishes = evt.orderedDishes.filter((d) => d.recipeId !== recipeId);
    get().upsertEvent({ ...evt, orderedDishes: nextDishes, updatedAt: new Date().toISOString() });
  },

  applySyncedEvent: (event) => {
    const exists = get().events.some((e) => e.id === event.id);
    const events = exists
      ? get().events.map((e) => (e.id === event.id ? event : e))
      : [event, ...get().events];
    set({ events });
    persistKitchenCache({ ...get(), events });
  },

  // ── Shopping ───────────────────────────────────────────────────────────────

  upsertShoppingItem: (item) => {
    const exists = get().shoppingItems.some((s) => s.id === item.id);
    const shoppingItems = exists
      ? get().shoppingItems.map((s) => (s.id === item.id ? item : s))
      : [...get().shoppingItems, item];
    set({ shoppingItems });
    persistKitchenCache({ ...get(), shoppingItems });
    if (storage.getAuthToken()) {
      void apiRepository.upsertShoppingItem(item);
    }
  },

  deleteShoppingItem: (itemId) => {
    const shoppingItems = get().shoppingItems.filter((s) => s.id !== itemId);
    set({ shoppingItems });
    persistKitchenCache({ ...get(), shoppingItems });
    if (storage.getAuthToken()) {
      void apiRepository.deleteShoppingItem(itemId);
    }
  },

  rebuildShoppingFromEvent: (eventId) => {
    const evt = eventId ? get().events.find((e) => e.id === eventId) : get().getActiveEvent();
    if (!evt) return;

    const recipes = useRecipeStore.getState().recipes;
    const plans = evt.orderedDishes
      .map((d) => {
        const recipe = recipes.find((r) => r.id === d.recipeId);
        return recipe ? { recipe, portions: d.portions || 1 } : null;
      })
      .filter((p): p is { recipe: NonNullable<typeof p>["recipe"]; portions: number } =>
        Boolean(p),
      );

    const prevManual = get().shoppingItems.filter((i) => i.isManual);
    const prevCheckedMap = new Map(get().shoppingItems.map((i) => [i.standardName, i.checked]));
    const aggregated = aggregateShoppingList(plans, get().pantryStaples, get().fridgeItems);
    const zoneMap = get().ingredientZoneMap;

    const merged = aggregated.map((item) => ({
      ...item,
      category: zoneMap[item.standardName] || item.category,
      checked: prevCheckedMap.get(item.standardName) || false,
    }));

    for (const manual of prevManual) {
      const index = merged.findIndex((m) => m.standardName === manual.standardName);
      if (index < 0) merged.push(manual);
      else if (starchName(manual.standardName)) merged[index] = manual;
    }

    set({ shoppingItems: merged });
    persistKitchenCache({ ...get(), shoppingItems: merged });
    if (storage.getAuthToken()) {
      void apiRepository.bulkShoppingItems(merged, "replace");
    }
  },

  addManualShoppingItem: (input, preferredCategory) => {
    const clean = input.trim();
    if (!clean) return false;
    const parsed = parseFreeIngredientLine(clean);
    if (!parsed) return false;

    const misc = classifyShoppingMisc(parsed.standardName);
    const zoneMap = get().ingredientZoneMap;
    const category = preferredCategory || zoneMap[parsed.standardName] || misc.category;
    const displayAmount =
      parsed.amount !== null ? `${parsed.amount}${parsed.unit}` : parsed.amountText || "1份";

    const existing = get().shoppingItems.find((i) => i.standardName === parsed.standardName);
    if (existing) {
      const updated: ShoppingItem = {
        ...existing,
        isManual: starchName(existing.standardName) ? true : existing.isManual,
        isStaple: false,
        checked: false,
        totalAmount: parsed.amount,
        unit: parsed.unit,
        displayAmount,
        category,
        nonStockable: misc.nonStockable,
      };
      get().upsertShoppingItem(updated);
      return true;
    }

    const item: ShoppingItem = {
      id: `shop-manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      standardName: parsed.standardName,
      category,
      totalAmount: parsed.amount,
      unit: parsed.unit,
      displayAmount,
      sources: ["随手添项"],
      isStaple: false,
      isManual: true,
      nonStockable: misc.nonStockable,
      checked: false,
    };
    get().upsertShoppingItem(item);
    return true;
  },

  addMissingIngredientsToShopping: (names, recipeTitle) => {
    let added = 0;
    const next = [...get().shoppingItems];
    const changedItems: ShoppingItem[] = [];
    const zoneMap = get().ingredientZoneMap;
    for (const rawName of names) {
      const clean = rawName.trim();
      if (!clean) continue;
      const existing = next.find((i) => i.standardName === clean);
      if (existing) {
        const updated: ShoppingItem = {
          ...existing,
          isStaple: false,
          checked: false,
          sources: existing.sources.includes(recipeTitle)
            ? existing.sources
            : [...existing.sources, recipeTitle],
        };
        const idx = next.indexOf(existing);
        next[idx] = updated;
        changedItems.push(updated);
      } else {
        const norm = normalizeIngredient(clean);
        const created: ShoppingItem = {
          id: `shop-miss-${Date.now().toString(36)}-${added}`,
          standardName: norm.standardName,
          category: zoneMap[norm.standardName] || norm.category,
          totalAmount: null,
          unit: "",
          displayAmount: "适量",
          sources: [recipeTitle],
          isStaple: false,
          isManual: true,
          nonStockable: isNonStockableMisc(norm.standardName),
          checked: false,
        };
        next.push(created);
        changedItems.push(created);
        added += 1;
      }
    }
    set({ shoppingItems: next });
    persistKitchenCache({ ...get(), shoppingItems: next });
    if (storage.getAuthToken() && changedItems.length > 0) {
      void apiRepository.bulkShoppingItems(changedItems, "upsert");
    }
    return added;
  },

  promoteStapleToBuy: (id) => {
    const target = get().shoppingItems.find((i) => i.id === id);
    if (!target) return;
    get().upsertShoppingItem({
      ...target, isStaple: false, checked: false,
      isManual: starchName(target.standardName) ? true : target.isManual,
    });
  },

  demoteToStaple: (id) => {
    const target = get().shoppingItems.find((i) => i.id === id);
    if (!target) return;
    get().upsertShoppingItem({ ...target, isStaple: true, checked: false });
  },

  toggleShoppingCheck: (id) => {
    const target = get().shoppingItems.find((i) => i.id === id);
    if (!target) return;
    get().upsertShoppingItem({ ...target, checked: !target.checked });
  },

  updateShoppingItem: (id, patch) => {
    const target = get().shoppingItems.find((i) => i.id === id);
    if (!target) return;
    get().upsertShoppingItem({
      ...target,
      ...(patch.standardName !== undefined
        ? { standardName: patch.standardName.trim() || target.standardName }
        : {}),
      ...(patch.displayAmount?.trim() && patch.displayAmount.trim() !== target.displayAmount
        ? shoppingAmount(patch.displayAmount.trim())
        : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
    });
  },

  adjustShoppingItemAmount: (id, delta) => {
    const i = get().shoppingItems.find((item) => item.id === id);
    if (!i) return;
    let updated: ShoppingItem;
    if (i.totalAmount != null && i.unit) {
      const step = i.unit === "g" || i.unit === "ml" ? 50 : 1;
      const nextVal = Math.max(step, i.totalAmount + delta * step);
      updated = { ...i, totalAmount: nextVal, displayAmount: `${nextVal}${i.unit}` };
    } else {
      const m = i.displayAmount.match(/^(\d+(?:\.\d+)?)(.*)$/);
      if (m) {
        const cur = Number.parseFloat(m[1]);
        const unit = m[2] || "份";
        const step = unit === "g" || unit === "ml" ? 50 : 1;
        const nextVal = Math.max(step, cur + delta * step);
        updated = { ...i, totalAmount: nextVal, unit, displayAmount: `${nextVal}${unit}` };
      } else {
        const nextVal = Math.max(1, 1 + delta);
        updated = { ...i, totalAmount: nextVal, unit: "份", displayAmount: `${nextVal}份` };
      }
    }
    get().upsertShoppingItem(updated);
  },

  removeShoppingItem: (id) => {
    get().deleteShoppingItem(id);
  },

  clearShoppingCategory: (category) => {
    const { shoppingItems, ingredientZoneMap } = get();
    const isTarget = (i: ShoppingItem) =>
      !i.isStaple && (ingredientZoneMap[i.standardName] || i.category) === category;
    const removed = shoppingItems.filter(isTarget).length;
    if (removed === 0) return 0;
    const next = shoppingItems.filter((i) => !isTarget(i));
    set({ shoppingItems: next });
    persistKitchenCache({ ...get(), shoppingItems: next });
    if (storage.getAuthToken()) {
      void apiRepository.bulkShoppingItems(next, "replace");
    }
    return removed;
  },

  clearCheckedShoppingItems: () => {
    const next = get().shoppingItems.filter((i) => !i.checked);
    set({ shoppingItems: next });
    persistKitchenCache({ ...get(), shoppingItems: next });
    if (storage.getAuthToken()) {
      void apiRepository.bulkShoppingItems(next, "replace");
    }
  },

  clearAllShoppingItems: () => {
    set({ shoppingItems: [] });
    persistKitchenCache({ ...get(), shoppingItems: [] });
    if (storage.getAuthToken()) {
      void apiRepository.bulkShoppingItems([], "replace");
    }
  },

  restockCheckedToFridge: () => get().putAwayShopping(
    get().shoppingItems.filter(item => item.checked).map(item => item.id), { destination: "fridge" },
  ),

  putAwayShopping: async (itemIds, target) => {
    const ids = new Set(itemIds);
    const selected = get().shoppingItems.filter(item => ids.has(item.id) && !item.isStaple);
    const items = selected.filter(canStock);
    const skippedMisc = selected.length - items.length;
    if (!items.length) return { addedCount: 0, skippedMisc };

    const { fridgeItems, quickFridgePicks } = get();
    const payload: PutAwayShopping = { itemIds: items.map(item => item.id), destination: target.destination };
    const localStock = new Map<string, FridgeItem>();
    if (target.destination === "fridge") {
      const stock = new Map(fridgeItems.map(item => [item.standardName, item]));
      for (const item of items) {
        const name = item.standardName;
        const previous = localStock.get(name) ?? stock.get(name);
        const zone = target.zone ?? suggestedZone(item, previous, quickFridgePicks);
        localStock.set(name, putInFridge(item, previous, zone, previous?.id ?? `fr-${uid()}`));
      }
      payload.zoneOverrides = Object.fromEntries([...localStock].map(([name, f]) => [name, f.zone!]));
      payload.fridgeIds = Object.fromEntries([...localStock].map(([name, f]) => [name, f.id]));
    } else if (target.starchType) {
      payload.starchType = target.starchType;
    }

    const token = storage.getAuthToken();
    const response = token ? await apiRepository.putAwayShopping(payload) : null;
    if (token !== storage.getAuthToken()) return { addedCount: 0, skippedMisc };
    const moved = new Set(response?.stockedIds ?? payload.itemIds);
    const names = new Set(items.filter(item => moved.has(item.id)).map(item => item.standardName));
    if (!names.size) return { addedCount: 0, skippedMisc };

    // Apply just the transferred rows. Edits made elsewhere while the request
    // was in flight must not disappear under an older full-list response.
    const shoppingItems = get().shoppingItems.filter(item => !moved.has(item.id));
    if (target.destination === "pantry") {
      if (target.starchType && names.delete("淀粉")) names.add(target.starchType);
      set(applyPantryChange([...new Set([...get().pantryStaples, ...names])], shoppingItems));
    } else {
      const incoming = response?.fridgeItems ?? [...localStock.values()];
      const changed = incoming.filter(item => names.has(item.standardName));
      set({ shoppingItems, fridgeItems: [...changed, ...get().fridgeItems.filter(item => !names.has(item.standardName))] });
    }
    persistKitchenCache(get());
    return { addedCount: moved.size, skippedMisc };
  },

  // ── Fridge ─────────────────────────────────────────────────────────────────

  upsertFridgeItem: (item) => {
    const exists = get().fridgeItems.some((f) => f.id === item.id);
    const fridgeItems = exists
      ? get().fridgeItems.map((f) => (f.id === item.id ? item : f))
      : [item, ...get().fridgeItems];
    set({ fridgeItems });
    persistKitchenCache({ ...get(), fridgeItems });
    if (storage.getAuthToken()) {
      void apiRepository.upsertFridgeItem(item);
    }
  },

  deleteFridgeItem: (itemId) => {
    const fridgeItems = get().fridgeItems.filter((f) => f.id !== itemId);
    set({ fridgeItems });
    persistKitchenCache({ ...get(), fridgeItems });
    if (storage.getAuthToken()) {
      void apiRepository.deleteFridgeItem(itemId);
    }
  },

  addQuickFridgeItem: (input, zone) => {
    const clean = input.trim();
    if (!clean) return false;
    const parts = clean
      .split(/[、，,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const fridge = [...get().fridgeItems];
    const touched: FridgeItem[] = [];

    for (const part of parts) {
      const parsed = parseFreeIngredientLine(part);
      if (!parsed) continue;
      const targetZone = zone || inferDefaultStorageZone(parsed.standardName, parsed.category);
      const note =
        parsed.amount !== null
          ? `${parsed.amount}${parsed.unit}`
          : parsed.amountText && parsed.amountText !== "适量"
            ? parsed.amountText
            : undefined;

      const idx = fridge.findIndex((f) => f.standardName === parsed.standardName);
      if (idx >= 0) {
        const updated: FridgeItem = {
          ...fridge[idx],
          zone: targetZone,
          ...(note ? { note } : {}),
        };
        fridge[idx] = updated;
        touched.push(updated);
      } else {
        const created: FridgeItem = {
          id: `fr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          standardName: parsed.standardName,
          category: parsed.category,
          zone: targetZone,
          quantity: parsed.amount ?? undefined,
          unit: parsed.unit || undefined,
          note,
          urgent: false,
        };
        fridge.unshift(created);
        touched.push(created);
      }
    }

    if (touched.length > 0) {
      set({ fridgeItems: fridge });
      persistKitchenCache({ ...get(), fridgeItems: fridge });
      if (storage.getAuthToken()) {
        if (touched.length === 1) {
          void apiRepository.upsertFridgeItem(touched[0]);
        } else {
          void apiRepository.bulkFridgeItems(touched, "upsert");
        }
      }
      return true;
    }
    return false;
  },

  toggleQuickFridgeChip: (name, zone) => {
    const existing = get().fridgeItems.find((f) => f.standardName === name);
    if (existing) {
      get().removeFridgeItem(existing.id);
      return "removed";
    }
    get().addQuickFridgeItem(name, zone);
    return "added";
  },

  toggleFridgeUrgent: (id) => {
    const target = get().fridgeItems.find((f) => f.id === id);
    if (!target) return;
    get().upsertFridgeItem({ ...target, urgent: !target.urgent });
  },

  updateFridgeItemMeta: (id, patch) => {
    const target = get().fridgeItems.find((f) => f.id === id);
    if (!target) return;
    get().upsertFridgeItem({
      ...target,
      ...(patch.zone !== undefined ? { zone: patch.zone } : {}),
      ...(patch.note !== undefined ? { note: patch.note.trim() || null } : {}),
    });
  },

  removeFridgeItem: (id) => {
    get().deleteFridgeItem(id);
  },

  // ── Kitchen Settings ───────────────────────────────────────────────────────

  addPantryStaple: async (name) => {
    const clean = name.trim();
    if (!clean || get().pantryStaples.includes(clean)) return false;
    const next = [...get().pantryStaples, clean];
    set(applyPantryChange(next, get().shoppingItems));
    persistKitchenCache(get());
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ pantryStaples: next });
    }
    return true;
  },

  removePantryStaple: async (name) => {
    const next = get().pantryStaples.filter((s) => s !== name);
    set(applyPantryChange(next, get().shoppingItems));
    persistKitchenCache(get());
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ pantryStaples: next });
    }
  },

  addQuickMiscOption: async (name) => {
    const clean = name.trim();
    if (!clean || get().quickMiscItems.includes(clean)) return false;
    const next = [...get().quickMiscItems, clean];
    set({ quickMiscItems: next });
    persistKitchenCache({ ...get(), quickMiscItems: next });
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ quickMiscItems: next });
    }
    return true;
  },

  removeQuickMiscOption: async (name) => {
    const next = get().quickMiscItems.filter((s) => s !== name);
    set({ quickMiscItems: next });
    persistKitchenCache({ ...get(), quickMiscItems: next });
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ quickMiscItems: next });
    }
  },

  renameQuickMiscOption: async (oldName, nextName) => {
    const clean = nextName.trim();
    if (!clean || (clean !== oldName && get().quickMiscItems.includes(clean))) return false;
    const next = get().quickMiscItems.map((s) => (s === oldName ? clean : s));
    set({ quickMiscItems: next });
    persistKitchenCache({ ...get(), quickMiscItems: next });
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ quickMiscItems: next });
    }
    return true;
  },

  addQuickFridgePick: async (zone, name) => {
    const clean = name.trim();
    const current = get().quickFridgePicks[zone] || [];
    if (!clean || current.includes(clean)) return false;
    const next = { ...get().quickFridgePicks, [zone]: [...current, clean] };
    set({ quickFridgePicks: next });
    persistKitchenCache({ ...get(), quickFridgePicks: next });
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ quickFridgePicks: next });
    }
    return true;
  },

  removeQuickFridgePick: async (zone, name) => {
    const next = {
      ...get().quickFridgePicks,
      [zone]: (get().quickFridgePicks[zone] || []).filter((i) => i !== name),
    };
    set({ quickFridgePicks: next });
    persistKitchenCache({ ...get(), quickFridgePicks: next });
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ quickFridgePicks: next });
    }
  },

  renameQuickFridgePick: async (zone, oldName, nextName) => {
    const clean = nextName.trim();
    const list = get().quickFridgePicks[zone] || [];
    if (!clean || (clean !== oldName && list.includes(clean))) return false;
    const next = {
      ...get().quickFridgePicks,
      [zone]: list.map((i) => (i === oldName ? clean : i)),
    };
    set({ quickFridgePicks: next });
    persistKitchenCache({ ...get(), quickFridgePicks: next });
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ quickFridgePicks: next });
    }
    return true;
  },

  addAisleCategory: async (name) => {
    const clean = name.trim();
    if (!clean || get().aisleCategories.includes(clean)) return false;
    const next = [...get().aisleCategories, clean];
    set({ aisleCategories: next });
    persistKitchenCache({ ...get(), aisleCategories: next });
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ aisleCategories: next });
    }
    return true;
  },

  renameAisleCategory: async (oldName, nextName) => {
    const clean = nextName.trim();
    if (!clean || (clean !== oldName && get().aisleCategories.includes(clean))) return false;
    const nextAisles = get().aisleCategories.map((a) => (a === oldName ? clean : a));
    const nextMap: Record<string, string> = {};
    for (const [k, v] of Object.entries(get().ingredientZoneMap)) {
      nextMap[k] = v === oldName ? clean : v;
    }
    const nextShop = get().shoppingItems.map((i) =>
      i.category === oldName ? { ...i, category: clean } : i,
    );
    set({ aisleCategories: nextAisles, ingredientZoneMap: nextMap, shoppingItems: nextShop });
    persistKitchenCache({
      ...get(),
      aisleCategories: nextAisles,
      ingredientZoneMap: nextMap,
      shoppingItems: nextShop,
    });
    if (storage.getAuthToken()) {
      await apiRepository.bulkShoppingItems(nextShop, "replace");
      await apiRepository.patchKitchenSettings({
        aisleCategories: nextAisles,
        ingredientZoneMap: nextMap,
      });
    }
    return true;
  },

  removeAisleCategory: async (name) => {
    if (get().aisleCategories.length <= 1) return false;
    const nextAisles = get().aisleCategories.filter((a) => a !== name);
    const fallback = nextAisles[nextAisles.length - 1];
    const nextMap: Record<string, string> = {};
    for (const [k, v] of Object.entries(get().ingredientZoneMap)) {
      if (v !== name) nextMap[k] = v;
    }
    const nextShop = get().shoppingItems.map((i) =>
      i.category === name ? { ...i, category: fallback } : i,
    );
    set({ aisleCategories: nextAisles, ingredientZoneMap: nextMap, shoppingItems: nextShop });
    persistKitchenCache({
      ...get(),
      aisleCategories: nextAisles,
      ingredientZoneMap: nextMap,
      shoppingItems: nextShop,
    });
    if (storage.getAuthToken()) {
      await apiRepository.bulkShoppingItems(nextShop, "replace");
      await apiRepository.patchKitchenSettings({
        aisleCategories: nextAisles,
        ingredientZoneMap: nextMap,
      });
    }
    return true;
  },

  reorderAisleCategories: async (nextOrder) => {
    set({ aisleCategories: nextOrder });
    persistKitchenCache({ ...get(), aisleCategories: nextOrder });
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ aisleCategories: nextOrder });
    }
  },

  setIngredientZone: async (ingredientName, zoneName) => {
    const cleanIng = ingredientName.trim();
    const cleanZone = zoneName.trim();
    if (!cleanIng || !cleanZone) return;
    const nextMap = { ...get().ingredientZoneMap, [cleanIng]: cleanZone };
    const nextShop = get().shoppingItems.map((i) =>
      i.standardName === cleanIng ? { ...i, category: cleanZone } : i,
    );
    set({ ingredientZoneMap: nextMap, shoppingItems: nextShop });
    persistKitchenCache({ ...get(), ingredientZoneMap: nextMap, shoppingItems: nextShop });
    if (storage.getAuthToken()) {
      await apiRepository.bulkShoppingItems(nextShop, "replace");
      await apiRepository.patchKitchenSettings({ ingredientZoneMap: nextMap });
    }
  },

  removeIngredientZone: async (ingredientName) => {
    const nextMap = { ...get().ingredientZoneMap };
    delete nextMap[ingredientName];
    set({ ingredientZoneMap: nextMap });
    persistKitchenCache({ ...get(), ingredientZoneMap: nextMap });
    if (storage.getAuthToken()) {
      await apiRepository.patchKitchenSettings({ ingredientZoneMap: nextMap });
    }
  },

  setFriendTaboos: (friendTaboos) => {
    set({ friendTaboos });
    persistKitchenCache({ ...get(), friendTaboos });
  },

  replaceImportedKitchenData: async (data) => {
    const patchState: Partial<KitchenStoreState> = {};
    const settingsPatch: Record<string, unknown> = {};

    if (data.pantryStaples) {
      patchState.pantryStaples = data.pantryStaples;
      settingsPatch.pantryStaples = data.pantryStaples;
    }
    if (data.aisleCategories && data.aisleCategories.length > 0) {
      patchState.aisleCategories = data.aisleCategories;
      settingsPatch.aisleCategories = data.aisleCategories;
    }
    if (data.ingredientZoneMap) {
      patchState.ingredientZoneMap = data.ingredientZoneMap;
      settingsPatch.ingredientZoneMap = data.ingredientZoneMap;
    }
    if (data.quickMiscItems) {
      patchState.quickMiscItems = data.quickMiscItems;
      settingsPatch.quickMiscItems = data.quickMiscItems;
    }
    if (data.quickFridgePicks) {
      patchState.quickFridgePicks = data.quickFridgePicks;
      settingsPatch.quickFridgePicks = data.quickFridgePicks;
    }
    if (data.friendTaboos) {
      patchState.friendTaboos = data.friendTaboos;
      settingsPatch.friendTaboos = data.friendTaboos;
      useAuthStore.setState({ friendTaboos: data.friendTaboos });
    }
    if (data.fridgeItems) {
      patchState.fridgeItems = data.fridgeItems;
    }
    if (data.shoppingItems || data.pantryStaples) {
      patchState.shoppingItems = refreshStarchItems(
        data.shoppingItems ?? get().shoppingItems, data.pantryStaples ?? get().pantryStaples,
      );
    }
    if (data.events) {
      patchState.events = data.events;
    }

    set(patchState);
    persistKitchenCache({ ...get(), ...patchState });

    if (storage.getAuthToken()) {
      if (Object.keys(settingsPatch).length > 0) {
        await apiRepository.patchKitchenSettings(settingsPatch);
      }
      if (data.fridgeItems) {
        await apiRepository.bulkFridgeItems(data.fridgeItems, "replace");
      }
      if (data.shoppingItems && patchState.shoppingItems) {
        await apiRepository.bulkShoppingItems(patchState.shoppingItems, "replace");
      }
      if (data.events) {
        for (const evt of data.events) {
          await apiRepository.upsertEvent(evt);
        }
      }
    }
  },
}));

const identitySelector = (state: KitchenStoreState) => state;

const useKitchenStoreHook = (<U = KitchenStoreState>(
  selector?: (state: KitchenStoreState) => U,
): U => {
  const sel = selector ?? (identitySelector as unknown as (state: KitchenStoreState) => U);
  return useSyncExternalStore(
    kitchenStoreApi.subscribe,
    () => sel(kitchenStoreApi.getState()),
    () => sel(kitchenStoreApi.getState()),
  );
}) as UseBoundClientStore<KitchenStoreState>;

export const useKitchenStore: UseBoundClientStore<KitchenStoreState> = Object.assign(
  useKitchenStoreHook,
  kitchenStoreApi,
);
