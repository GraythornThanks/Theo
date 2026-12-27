import { useSyncExternalStore } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiRepository } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";
import { isPendingRecipe } from "@/core/kitchen/recipeIdeas";
import { INITIAL_RECIPE_TAGS, normalizeIngredient } from "@/core/kitchen/dict/ingredients";
import type { Recipe, SpaceSnapshotPayload } from "@/types/kitchen";
import { toast } from "./toastStore";

export function recipeEdits() {
  return storage.recipeEdits(apiRepository.resolveServerOrigin());
}

export function matchesSelectedTags(recipeTags: string[], selectedTags: string[]): boolean {
  if (selectedTags.length === 0) return true;
  return selectedTags.every((tag) => recipeTags.includes(tag));
}

type RecipeFilter = "completed" | "ideas" | "draft";

interface RecipeStoreState {
  recipes: Recipe[];
  managedTags: string[];
  statusFilter: RecipeFilter;
  keyword: string;
  selectedFilterTags: string[];
  onlySignature: boolean;
  loaded: boolean;
  // Backward-compatible aliases
  searchQuery: string;
  activeTag: string;
  showDrafts: boolean;

  hydrateFromSnapshot: (
    payload: Pick<SpaceSnapshotPayload, "recipes" | "tags" | "recipeTags">,
  ) => void;
  setStatusFilter: (status: RecipeFilter) => void;
  setKeyword: (kw: string) => void;
  setSearchQuery: (q: string) => void;
  setActiveTag: (tag: string) => void;
  setOnlySignature: (val: boolean) => void;
  setShowDrafts: (val: boolean) => void;
  handleSignatureClick: () => void;
  toggleSignatureCheck: () => void;
  handleTagClick: (tag: string) => void;
  toggleTagCheck: (tag: string) => void;
  clearFilters: () => void;

  getById: (id: string) => Recipe | undefined;
  getAllIngredientTags: () => string[];
  getVisibleRecipes: () => Recipe[];
  getCompletedRecipes: () => Recipe[];
  getDraftRecipes: () => Recipe[];

  upsertRecipe: (recipe: Recipe) => Promise<void>;
  markRecipeCompleted: (id: string) => Promise<boolean>;
  removeRecipe: (id: string) => Promise<void>;
  deleteRecipe: (id: string) => void;
  toggleSignature: (id: string) => Promise<void>;
  addManagedTag: (tag: string) => Promise<boolean>;
  renameManagedTag: (oldTag: string, nextTag: string) => Promise<boolean>;
  removeManagedTag: (tag: string) => Promise<void>;
  reorderManagedTags: (nextTags: string[]) => Promise<void>;
  saveManagedTags: (tags: string[]) => void;
  mergeImportedData: (
    incomingRecipes: Recipe[],
    incomingTags?: string[],
  ) => Promise<{ added: number; updated: number }>;
  replaceAllRecipes: (nextRecipes: Recipe[], nextTags?: string[]) => Promise<void>;
  resetStore: () => void;
}

async function patchKitchenCacheRecipes(recipes: Recipe[], tags: string[]): Promise<void> {
  const existing = await storage.getKitchenSnapshot();
  await storage.setKitchenSnapshot({
    recipes,
    tags,
    events: existing?.events ?? [],
    activeEventId: existing?.activeEventId ?? "",
    fridgeItems: existing?.fridgeItems ?? [],
    shoppingItems: existing?.shoppingItems ?? [],
    pantryStaples: existing?.pantryStaples ?? [],
    aisleCategories: existing?.aisleCategories ?? [],
    ingredientZoneMap: existing?.ingredientZoneMap ?? {},
    quickMiscItems: existing?.quickMiscItems ?? [],
    quickFridgePicks: existing?.quickFridgePicks ?? {},
    friendTaboos: existing?.friendTaboos ?? [],
    cachedAt: new Date().toISOString(),
  });
}

type UseBoundClientStore<T> = {
  (): T;
  <U>(selector: (state: T) => U): U;
} & StoreApi<T>;

const recipeStoreApi = createStore<RecipeStoreState>((set, get) => ({
  recipes: [],
  managedTags: [...INITIAL_RECIPE_TAGS],
  statusFilter: "completed",
  keyword: "",
  selectedFilterTags: [],
  onlySignature: false,
  loaded: false,
  searchQuery: "",
  activeTag: "",
  showDrafts: false,

  hydrateFromSnapshot: (payload) => {
    const recipes = Array.isArray(payload.recipes) ? payload.recipes : [];
    const incomingTags = Array.isArray(payload.recipeTags)
      ? payload.recipeTags
      : Array.isArray(payload.tags)
        ? payload.tags
        : [];
    const managedTags = incomingTags.length > 0 ? incomingTags : [...INITIAL_RECIPE_TAGS];
    set({ recipes, managedTags, loaded: true });
    void patchKitchenCacheRecipes(recipes, managedTags);
  },

  setStatusFilter: (statusFilter) =>
    set({ statusFilter, showDrafts: statusFilter === "draft" }),
  setKeyword: (keyword) => set({ keyword, searchQuery: keyword }),
  setSearchQuery: (q) => set({ keyword: q, searchQuery: q }),
  setActiveTag: (tag) =>
    set({
      activeTag: tag,
      selectedFilterTags: tag ? [tag] : [],
      onlySignature: false,
    }),
  setOnlySignature: (onlySignature) => set({ onlySignature }),
  setShowDrafts: (showDrafts) =>
    set({ showDrafts, statusFilter: showDrafts ? "draft" : "completed" }),

  handleSignatureClick: () => {
    const { onlySignature, selectedFilterTags } = get();
    if (onlySignature && selectedFilterTags.length === 0) {
      set({ onlySignature: false });
    } else {
      set({ selectedFilterTags: [], activeTag: "", onlySignature: true });
    }
  },

  toggleSignatureCheck: () => {
    set((s) => ({ onlySignature: !s.onlySignature }));
  },

  handleTagClick: (tag) => {
    const { onlySignature, selectedFilterTags } = get();
    if (!onlySignature && selectedFilterTags.length === 1 && selectedFilterTags[0] === tag) {
      set({ selectedFilterTags: [], activeTag: "" });
    } else {
      set({ onlySignature: false, selectedFilterTags: [tag], activeTag: tag });
    }
  },

  toggleTagCheck: (tag) => {
    set((s) => {
      const exists = s.selectedFilterTags.includes(tag);
      const next = exists
        ? s.selectedFilterTags.filter((t) => t !== tag)
        : [...s.selectedFilterTags, tag];
      return { selectedFilterTags: next, activeTag: next[0] ?? "" };
    });
  },

  clearFilters: () =>
    set({
      selectedFilterTags: [],
      activeTag: "",
      onlySignature: false,
      keyword: "",
      searchQuery: "",
    }),

  getById: (id) => get().recipes.find((r) => r.id === id),

  getCompletedRecipes: () => get().recipes.filter((r) => !r.isDraft),

  getDraftRecipes: () => get().recipes.filter(r => r.isDraft && (!r.idea || r.idea.started)),

  getAllIngredientTags: () => {
    const { managedTags, statusFilter } = get();
    const pool = statusFilter === "draft" ? get().getDraftRecipes() : get().getCompletedRecipes();
    const ordered = [...managedTags];
    const seen = new Set(ordered);
    for (const r of pool) {
      for (const t of r.tags) {
        if (!seen.has(t)) {
          seen.add(t);
          ordered.push(t);
        }
      }
    }
    return ordered;
  },

  getVisibleRecipes: () => {
    const { statusFilter, keyword, selectedFilterTags, onlySignature } = get();
    if (statusFilter === "ideas") {
      const query = keyword.trim().toLowerCase();
      return get().recipes.filter(isPendingRecipe).filter(r =>
        [r.title, r.note, r.idea.source, r.idea.url].some(v => v?.toLowerCase().includes(query)),
      );
    }
    const base = statusFilter === "draft" ? get().getDraftRecipes() : get().getCompletedRecipes();
    const kw = keyword.trim().toLowerCase();
    const normKw = kw ? normalizeIngredient(kw).standardName.toLowerCase() : "";

    return base.filter((recipe) => {
      if (onlySignature && !recipe.isSignature) return false;
      if (!matchesSelectedTags(recipe.tags, selectedFilterTags)) return false;
      if (!kw) return true;

      const noteText = (recipe.note || recipe.pinnedTip || "").toLowerCase();
      const hitBowl = recipe.ingredientBowls?.some(
        (b) =>
          b.name.toLowerCase().includes(kw) ||
          b.items.some((line) => line.toLowerCase().includes(kw)),
      );
      return (
        recipe.title.toLowerCase().includes(kw) ||
        noteText.includes(kw) ||
        Boolean(hitBowl) ||
        recipe.tags.some((t) => t.toLowerCase().includes(kw)) ||
        recipe.ingredients.some(
          (i) =>
            (i.rawName || "").toLowerCase().includes(kw) ||
            i.standardName.toLowerCase().includes(normKw),
        )
      );
    });
  },

  upsertRecipe: async (recipe) => {
    const { recipes, managedTags } = get();
    const now = new Date().toISOString();
    const normalized: Recipe = { ...recipe, updatedAt: recipe.updatedAt || now };
    const idx = recipes.findIndex((r) => r.id === normalized.id);
    const nextRecipes =
      idx >= 0 ? recipes.map((r, i) => (i === idx ? normalized : r)) : [normalized, ...recipes];

    let nextTags = managedTags;
    let tagsChanged = false;
    for (const rawTag of normalized.tags) {
      const clean = rawTag.trim();
      if (clean && clean !== "全部" && clean !== "招牌" && !nextTags.includes(clean)) {
        nextTags = [...nextTags, clean];
        tagsChanged = true;
      }
    }

    set({ recipes: nextRecipes, managedTags: nextTags });
    void patchKitchenCacheRecipes(nextRecipes, nextTags);
    if (storage.getAuthToken()) {
      if (tagsChanged) {
        await apiRepository.saveRecipeTags(nextTags);
      }
      await apiRepository.upsertRecipe(normalized);
    }
  },

  markRecipeCompleted: async (id) => {
    const target = get().recipes.find((r) => r.id === id);
    if (!target || target.steps.length === 0) return false;
    const updated: Recipe = {
      ...target,
      isDraft: false,
      updatedAt: new Date().toISOString(),
    };
    const edits = recipeEdits();
    await get().upsertRecipe(updated);
    await edits.remove(id);
    return true;
  },

  removeRecipe: async (id) => {
    void recipeEdits().remove(id);
    const next = get().recipes.filter((r) => r.id !== id);
    set({ recipes: next });
    void patchKitchenCacheRecipes(next, get().managedTags);
    if (storage.getAuthToken()) {
      await apiRepository.deleteRecipe(id);
    }
  },

  deleteRecipe: (id) => {
    const target = get().recipes.find((r) => r.id === id);
    void get().removeRecipe(id);
    if (target) {
      toast(`已删除菜谱「${target.title}」`);
    }
  },

  toggleSignature: async (id) => {
    const target = get().recipes.find((r) => r.id === id);
    if (!target) return;
    await get().upsertRecipe({ ...target, isSignature: !target.isSignature });
  },

  addManagedTag: async (tag) => {
    const clean = tag.trim().slice(0, 16);
    if (!clean || clean === "全部" || clean === "招牌") return false;
    if (get().managedTags.includes(clean)) return false;
    const next = [...get().managedTags, clean];
    set({ managedTags: next });
    void patchKitchenCacheRecipes(get().recipes, next);
    if (storage.getAuthToken()) {
      await apiRepository.saveRecipeTags(next);
    }
    return true;
  },

  renameManagedTag: async (oldTag, nextTag) => {
    const clean = nextTag.trim().slice(0, 16);
    if (!clean || clean === "全部" || clean === "招牌") return false;
    const currentTags = get().managedTags;
    if (!currentTags.includes(oldTag)) return false;
    if (clean === oldTag) return true;
    if (currentTags.includes(clean)) return false;

    const nextTags = currentTags.map((t) => (t === oldTag ? clean : t));
    const changedRecipes: Recipe[] = [];
    const nextRecipes = get().recipes.map((r) => {
      if (!r.tags.includes(oldTag)) return r;
      const replaced = Array.from(new Set(r.tags.map((t) => (t === oldTag ? clean : t))));
      const updated = { ...r, tags: replaced, updatedAt: new Date().toISOString() };
      changedRecipes.push(updated);
      return updated;
    });

    set((s) => ({
      managedTags: nextTags,
      recipes: nextRecipes,
      selectedFilterTags: s.selectedFilterTags.map((t) => (t === oldTag ? clean : t)),
      activeTag: s.activeTag === oldTag ? clean : s.activeTag,
    }));
    void patchKitchenCacheRecipes(nextRecipes, nextTags);
    if (storage.getAuthToken()) {
      await apiRepository.saveRecipeTags(nextTags);
      for (const r of changedRecipes) {
        await apiRepository.upsertRecipe(r);
      }
    }
    return true;
  },

  removeManagedTag: async (tag) => {
    const next = get().managedTags.filter((t) => t !== tag);
    set((s) => ({
      managedTags: next,
      selectedFilterTags: s.selectedFilterTags.filter((t) => t !== tag),
      activeTag: s.activeTag === tag ? "" : s.activeTag,
    }));
    void patchKitchenCacheRecipes(get().recipes, next);
    if (storage.getAuthToken()) {
      await apiRepository.saveRecipeTags(next);
    }
  },

  reorderManagedTags: async (nextTags) => {
    const clean = Array.from(new Set(nextTags.map((t) => t.trim()).filter(Boolean)));
    set({ managedTags: clean });
    void patchKitchenCacheRecipes(get().recipes, clean);
    if (storage.getAuthToken()) {
      await apiRepository.saveRecipeTags(clean);
    }
  },

  saveManagedTags: (tags) => {
    void get().reorderManagedTags(tags);
  },

  mergeImportedData: async (incomingRecipes, incomingTags) => {
    const current = [...get().recipes];
    let added = 0;
    let updated = 0;

    for (const incoming of incomingRecipes) {
      // Titles can repeat. Meal orders reference the original recipe ID.
      const idx = current.findIndex((r) => r.id === incoming.id);
      if (idx >= 0) {
        const previous = current[idx];
        current[idx] = {
          ...incoming,
          showOnMenu: incoming.showOnMenu === undefined ? previous.showOnMenu : incoming.showOnMenu,
        };
        updated += 1;
      } else {
        current.unshift(incoming);
        added += 1;
      }
    }

    const nextTags = [...get().managedTags];
    for (const t of [...(incomingTags || []), ...incomingRecipes.flatMap((r) => r.tags)]) {
      const clean = t.trim();
      if (clean && clean !== "全部" && clean !== "招牌" && !nextTags.includes(clean)) {
        nextTags.push(clean);
      }
    }

    set({ recipes: current, managedTags: nextTags });
    void patchKitchenCacheRecipes(current, nextTags);
    if (storage.getAuthToken()) {
      await apiRepository.saveRecipeTags(nextTags);
      await apiRepository.bulkRecipes(current, "upsert");
    }
    return { added, updated };
  },

  replaceAllRecipes: async (nextRecipes, nextTags) => {
    const tags = nextTags && nextTags.length > 0 ? nextTags : get().managedTags;
    set({ recipes: nextRecipes, managedTags: tags });
    void patchKitchenCacheRecipes(nextRecipes, tags);
    if (storage.getAuthToken()) {
      await apiRepository.saveRecipeTags(tags);
      await apiRepository.bulkRecipes(nextRecipes, "replace");
    }
  },

  resetStore: () =>
    set({
      recipes: [],
      managedTags: [...INITIAL_RECIPE_TAGS],
      statusFilter: "completed",
      keyword: "",
      searchQuery: "",
      selectedFilterTags: [],
      activeTag: "",
      onlySignature: false,
      showDrafts: false,
      loaded: false,
    }),
}));

const identitySelector = (state: RecipeStoreState) => state;

const useRecipeStoreHook = (<U = RecipeStoreState>(
  selector?: (state: RecipeStoreState) => U,
): U => {
  const sel = selector ?? (identitySelector as unknown as (state: RecipeStoreState) => U);
  return useSyncExternalStore(
    recipeStoreApi.subscribe,
    () => sel(recipeStoreApi.getState()),
    () => sel(recipeStoreApi.getState()),
  );
}) as UseBoundClientStore<RecipeStoreState>;

export const useRecipeStore: UseBoundClientStore<RecipeStoreState> = Object.assign(
  useRecipeStoreHook,
  recipeStoreApi,
);
