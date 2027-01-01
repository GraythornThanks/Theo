import type { NoteDraft, QuickNote } from "@/types/notes";
import { del as idbDel, get as idbGet, set as idbSet, update as idbUpdate } from "idb-keyval";
import { syncSystemBars } from "./device";
import { resolveAppearance, type Appearance } from "@/lib/appearance";
import type { AccountUser, AuthType, UserRole } from "@/types/auth";
import type { RecipeEdit } from "@/core/kitchen/recipeForm";
import type { KitchenSnapshotCache } from "@/types/kitchen";
import type {
  CalendarView,
  PlannerSnapshotCache,
  SortMode,
  Task,
  ThemeMode,
} from "@/types/planner";

export const SYNC_STORAGE_KEYS = {
  APPEARANCE: "theo.appearance",
  THEME: "theo.theme",
  LEGACY_THEME: "rike.theme",
  AUTH_TOKEN: "theo.auth.token",
  AUTH_SERVER: "theo.auth.server",
  AUTH_USER: "theo.auth.user",
  AUTH_TYPE: "theo.auth.type",
  OFFLINE_ACCESS: "theo.auth.offline.v1",
  OFFLINE_DISABLED: "theo.device.disableOffline",
  AUTH_ROLE: "theo.auth.role",
  SERVER_ORIGIN: "theo.server.origin",
  UI_PREFS: "theo.ui.prefs",
  PLANNER_UI: "theo.planner.ui.v1",
  INVITE_NICKNAME: "theo.invite.nickname",
  TIMERS: "theo.timers.v1",
} as const;

export const IDB_STORAGE_KEYS = {
  NOTES: "theo:snapshot:notes",
  PLANNER_SNAPSHOT: "theo:snapshot:planner",
  KITCHEN_SNAPSHOT: "theo:snapshot:kitchen",
  SYNC_QUEUE: "theo:sync:queue",
} as const;

export interface UiPrefs {
  mobileFace: "planner" | "kitchen";
  lastPlannerPath: string;
  lastKitchenPath: string;
}

export interface PlannerUiPrefs {
  view?: string;
  calView?: CalendarView;
  tlScope?: string;
  tlOnlyMulti?: boolean;
  collapsed?: Record<string, boolean>;
  sort?: SortMode;
  listMode?: Record<string, "list" | "kanban">;
}

export interface PendingMutation {
  id: string;
  key: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body?: unknown;
  taskBase?: Partial<Task>;
  createdAt: string;
  attempts: number;
}

const DEFAULT_UI_PREFS: UiPrefs = {
  mobileFace: "planner",
  lastPlannerPath: "/tasks",
  lastKitchenPath: "/recipes",
};

// In-memory fallbacks for Node/Vitest or restricted environments
const memorySyncStore = new Map<string, string>();
const memoryAsyncStore = new Map<string, unknown>();

function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage !== null;
  } catch {
    return false;
  }
}

function hasIndexedDB(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

function syncGet(key: string): string | null {
  if (hasLocalStorage()) {
    try {
      return localStorage.getItem(key);
    } catch {
      // fall through
    }
  }
  return memorySyncStore.has(key) ? (memorySyncStore.get(key) ?? null) : null;
}

function syncSet(key: string, value: string): void {
  if (hasLocalStorage()) {
    try {
      localStorage.setItem(key, value);
      return;
    } catch {
      // fall through
    }
  }
  memorySyncStore.set(key, value);
}

function syncRemove(key: string): void {
  if (hasLocalStorage()) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
  memorySyncStore.delete(key);
}

async function asyncGet<T>(key: string): Promise<T | null> {
  if (hasIndexedDB()) {
    try {
      const value = await idbGet<T>(key);
      return value ?? null;
    } catch {
      // fall back to memory store
    }
  }
  return memoryAsyncStore.has(key) ? (memoryAsyncStore.get(key) as T) : null;
}

async function asyncSet<T>(key: string, value: T): Promise<void> {
  if (hasIndexedDB()) {
    try {
      await idbSet(key, value);
      return;
    } catch {
      // fall back to memory store
    }
  }
  memoryAsyncStore.set(key, value);
}

async function asyncDel(key: string): Promise<void> {
  if (hasIndexedDB()) {
    try {
      await idbDel(key);
    } catch {
      // ignore
    }
  }
  memoryAsyncStore.delete(key);
}

export function normalizeServerOrigin(raw: string): string {
  let clean = (raw || "").trim();
  if (!clean) return "";
  clean = clean.replace(/\/+$/, "");
  if (clean.endsWith("/api")) {
    clean = clean.slice(0, -4).replace(/\/+$/, "");
  }
  return clean;
}

export function applyThemeToDocument(mode: ThemeMode, appearance: Appearance = storage.getAppearance()): void {
  if (typeof document === "undefined") return;
  const prefersDark =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false;
  const isDark = mode === "dark" || (mode === "system" && prefersDark);
  const root = document.documentElement;
  root.dataset.appearance = appearance;
  root.classList.toggle("dark", isDark);
  const scheme = mode === "system" ? "light dark" : mode;
  root.style.colorScheme = scheme;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", scheme);
  syncSystemBars();
}

export interface OfflineAccess {
  scope: string;
  verifiedAt: number;
  expiresAt: number;
  hasNotes: boolean;
}

function workspaceServer(): string {
  return storage.getServerOrigin() || normalizeServerOrigin(import.meta.env.VITE_DEFAULT_SERVER_ORIGIN || "")
    || import.meta.env.VITE_API_BASE_URL || "";
}

export function workspaceScope(userId = storage.getAuthUser()?.id): string {
  return JSON.stringify([workspaceServer(), userId]);
}

function workspaceKey(key: string): string {
  return key + ":" + workspaceScope();
}

export const storage = {
  // ── Sync tier (<2KB keys) ────────────────────────────────────────────────────

  getAppearance(): Appearance {
    return resolveAppearance(syncGet(SYNC_STORAGE_KEYS.APPEARANCE));
  },

  setAppearance(appearance: Appearance): void {
    syncSet(SYNC_STORAGE_KEYS.APPEARANCE, appearance);
    applyThemeToDocument(storage.getTheme(), appearance);
  },

  getTheme(): ThemeMode {
    const raw =
      syncGet(SYNC_STORAGE_KEYS.THEME) || syncGet(SYNC_STORAGE_KEYS.LEGACY_THEME);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
    return "system";
  },

  setTheme(mode: ThemeMode): void {
    if (mode === "system") {
      syncRemove(SYNC_STORAGE_KEYS.LEGACY_THEME);
      syncRemove(SYNC_STORAGE_KEYS.THEME);
    } else {
      syncSet(SYNC_STORAGE_KEYS.THEME, mode);
    }
    applyThemeToDocument(mode);
  },

  getAuthToken(): string {
    const bound = syncGet(SYNC_STORAGE_KEYS.AUTH_SERVER);
    if (bound !== null && bound !== workspaceServer()) return "";
    return (syncGet(SYNC_STORAGE_KEYS.AUTH_TOKEN) || "").trim();
  },

  setAuthToken(token: string): void {
    const clean = (token || "").trim();
    if (clean !== storage.getAuthToken()) syncRemove(SYNC_STORAGE_KEYS.OFFLINE_ACCESS);
    if (!clean) {
      syncRemove(SYNC_STORAGE_KEYS.AUTH_TOKEN);
      syncRemove(SYNC_STORAGE_KEYS.AUTH_SERVER);
    } else {
      syncSet(SYNC_STORAGE_KEYS.AUTH_SERVER, workspaceServer());
      syncSet(SYNC_STORAGE_KEYS.AUTH_TOKEN, clean);
    }
  },

  getAuthUser(): AccountUser | null {
    const raw = syncGet(SYNC_STORAGE_KEYS.AUTH_USER);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as AccountUser;
      return parsed && typeof parsed.id === "string" ? parsed : null;
    } catch {
      return null;
    }
  },

  setAuthUser(user: AccountUser | null): void {
    if (!user) {
      syncRemove(SYNC_STORAGE_KEYS.AUTH_USER);
    } else {
      syncSet(SYNC_STORAGE_KEYS.AUTH_USER, JSON.stringify(user));
    }
  },

  getAuthType(): AuthType | null {
    const raw = syncGet(SYNC_STORAGE_KEYS.AUTH_TYPE);
    return raw === "session" || raw === "api_token" ? raw : null;
  },

  setAuthType(type: AuthType | null): void {
    if (!type) syncRemove(SYNC_STORAGE_KEYS.AUTH_TYPE);
    else syncSet(SYNC_STORAGE_KEYS.AUTH_TYPE, type);
  },

  getAuthRole(): UserRole {
    const raw = syncGet(SYNC_STORAGE_KEYS.AUTH_ROLE);
    if (raw === "owner" || raw === "guest") {
      return raw;
    }
    return "guest";
  },

  setAuthRole(role: UserRole | null): void {
    if (!role) syncRemove(SYNC_STORAGE_KEYS.AUTH_ROLE);
    else syncSet(SYNC_STORAGE_KEYS.AUTH_ROLE, role);
  },

  offlineEnabled(): boolean {
    return syncGet(SYNC_STORAGE_KEYS.OFFLINE_DISABLED) !== "1";
  },

  setOfflineEnabled(enabled: boolean): void {
    if (enabled) syncRemove(SYNC_STORAGE_KEYS.OFFLINE_DISABLED);
    else syncSet(SYNC_STORAGE_KEYS.OFFLINE_DISABLED, "1");
  },

  getOfflineAccess(): OfflineAccess | null {
    try {
      const data: OfflineAccess | null = JSON.parse(syncGet(SYNC_STORAGE_KEYS.OFFLINE_ACCESS) ?? "null");
      return data?.scope === workspaceScope() ? data : null;
    } catch {
      return null;
    }
  },

  setOfflineAccess(access: OfflineAccess): void {
    syncSet(SYNC_STORAGE_KEYS.OFFLINE_ACCESS, JSON.stringify(access));
  },

  clearAuthStorage(): void {
    syncRemove(SYNC_STORAGE_KEYS.OFFLINE_ACCESS);
    syncRemove(SYNC_STORAGE_KEYS.AUTH_TOKEN);
    syncRemove(SYNC_STORAGE_KEYS.AUTH_USER);
    syncRemove(SYNC_STORAGE_KEYS.AUTH_SERVER);
    syncRemove(SYNC_STORAGE_KEYS.AUTH_TYPE);
    syncRemove(SYNC_STORAGE_KEYS.AUTH_ROLE);
  },

  getServerOrigin(): string {
    return normalizeServerOrigin(syncGet(SYNC_STORAGE_KEYS.SERVER_ORIGIN) || "");
  },

  setServerOrigin(origin: string): string {
    const clean = normalizeServerOrigin(origin);
    if (!clean) {
      syncRemove(SYNC_STORAGE_KEYS.SERVER_ORIGIN);
    } else {
      syncSet(SYNC_STORAGE_KEYS.SERVER_ORIGIN, clean);
    }
    return clean;
  },

  getUiPrefs(): UiPrefs {
    const raw = syncGet(SYNC_STORAGE_KEYS.UI_PREFS);
    if (!raw) return { ...DEFAULT_UI_PREFS };
    try {
      const parsed = JSON.parse(raw) as Partial<UiPrefs>;
      return {
        mobileFace: parsed.mobileFace === "kitchen" ? "kitchen" : "planner",
        lastPlannerPath:
          typeof parsed.lastPlannerPath === "string" && parsed.lastPlannerPath.startsWith("/")
            ? parsed.lastPlannerPath
            : DEFAULT_UI_PREFS.lastPlannerPath,
        lastKitchenPath:
          typeof parsed.lastKitchenPath === "string" && parsed.lastKitchenPath.startsWith("/")
            ? parsed.lastKitchenPath
            : DEFAULT_UI_PREFS.lastKitchenPath,
      };
    } catch {
      return { ...DEFAULT_UI_PREFS };
    }
  },

  setUiPrefs(patch: Partial<UiPrefs>): UiPrefs {
    const next: UiPrefs = { ...storage.getUiPrefs(), ...patch };
    syncSet(SYNC_STORAGE_KEYS.UI_PREFS, JSON.stringify(next));
    return next;
  },

  getPlannerUiPrefs(): PlannerUiPrefs {
    const raw = syncGet(SYNC_STORAGE_KEYS.PLANNER_UI);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as PlannerUiPrefs;
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  },

  setPlannerUiPrefs(prefs: PlannerUiPrefs): void {
    syncSet(SYNC_STORAGE_KEYS.PLANNER_UI, JSON.stringify(prefs));
  },

  getInviteNickname(): string {
    return (syncGet(SYNC_STORAGE_KEYS.INVITE_NICKNAME) || "").trim();
  },

  setInviteNickname(name: string): void {
    const clean = (name || "").trim();
    if (!clean) syncRemove(SYNC_STORAGE_KEYS.INVITE_NICKNAME);
    else syncSet(SYNC_STORAGE_KEYS.INVITE_NICKNAME, clean);
  },

  getTimersRaw(): string | null {
    return syncGet(SYNC_STORAGE_KEYS.TIMERS);
  },

  setTimersRaw(raw: string): void {
    syncSet(SYNC_STORAGE_KEYS.TIMERS, raw);
  },

  clearTimers(): void {
    syncRemove(SYNC_STORAGE_KEYS.TIMERS);
  },

  // ── Async IndexedDB tier (snapshots + mutation queue) ────────────────────────

  getNotes() {
    return asyncGet<{ scope: string; notes: QuickNote[] }>(workspaceKey(IDB_STORAGE_KEYS.NOTES));
  },

  setNotes(scope: string, notes: QuickNote[]) {
    return asyncSet(workspaceKey(IDB_STORAGE_KEYS.NOTES), { scope, notes });
  },

  getNoteDraft(scope: string) {
    return asyncGet<NoteDraft>("theo:note-draft:" + scope);
  },

  setNoteDraft(scope: string, draft: NoteDraft | null) {
    const key = "theo:note-draft:" + scope;
    return draft ? asyncSet(key, draft) : asyncDel(key);
  },

  getPlannerSnapshot(): Promise<PlannerSnapshotCache | null> {
    return asyncGet<PlannerSnapshotCache>(workspaceKey(IDB_STORAGE_KEYS.PLANNER_SNAPSHOT));
  },

  setPlannerSnapshot(snapshot: PlannerSnapshotCache): Promise<void> {
    return asyncSet(workspaceKey(IDB_STORAGE_KEYS.PLANNER_SNAPSHOT), snapshot);
  },

  getKitchenSnapshot(): Promise<KitchenSnapshotCache | null> {
    return asyncGet<KitchenSnapshotCache>(workspaceKey(IDB_STORAGE_KEYS.KITCHEN_SNAPSHOT));
  },

  setKitchenSnapshot(snapshot: KitchenSnapshotCache): Promise<void> {
    return asyncSet(workspaceKey(IDB_STORAGE_KEYS.KITCHEN_SNAPSHOT), snapshot);
  },

  async updateKitchenRecipes(recipes: KitchenSnapshotCache["recipes"], tags: string[]): Promise<void> {
    const key = workspaceKey(IDB_STORAGE_KEYS.KITCHEN_SNAPSHOT);
    // A recipe save and a kitchen update can run together. Read and modify in one transaction.
    const update = (current?: KitchenSnapshotCache): KitchenSnapshotCache => ({
      events: [], activeEventId: "", fridgeItems: [], shoppingItems: [], pantryStaples: [],
      aisleCategories: [], ingredientZoneMap: {}, quickMiscItems: [], quickFridgePicks: {}, friendTaboos: [],
      ...current, recipes, tags, cachedAt: new Date().toISOString(),
    });
    if (hasIndexedDB()) {
      try {
        await idbUpdate(key, update);
        return;
      } catch { /* Same in-memory fallback as other caches. */ }
    }
    memoryAsyncStore.set(key, update(memoryAsyncStore.get(key) as KitchenSnapshotCache | undefined));
  },

  async getSyncQueue(): Promise<PendingMutation[]> {
    const rows = await asyncGet<(PendingMutation & { textBase?: Partial<Task> })[]>(workspaceKey(IDB_STORAGE_KEYS.SYNC_QUEUE));
    if (!Array.isArray(rows)) return [];
    // v0.2.21 only guarded title/notes; keep those preconditions during upgrade.
    return rows.map(({ textBase, ...row }) => textBase ? { ...row, taskBase: textBase } : row);
  },

  setSyncQueue(items: PendingMutation[]): Promise<void> {
    return asyncSet(workspaceKey(IDB_STORAGE_KEYS.SYNC_QUEUE), items);
  },

  // A new recipe and its entry in the draft box share the same local form.
  recipeEdits(server: string) {
    const user = storage.getAuthUser()?.id;
    const prefix = `theo:recipe-edit:v1:${JSON.stringify([server, user])}`;
    const current = `${prefix}:new`;
    const key = (id: string) => `${prefix}:id:${id}`;
    let writing: RecipeEdit | undefined;
    const detach = (id: string) => {
      if (syncGet(current) === id) syncRemove(current);
    };
    return {
      scope: prefix,
      async read(id?: string) {
        const target = id ?? syncGet(current);
        if (!target || !user) return null;
        const pending = syncGet(key(target));
        if (pending) {
          try {
            const edit: RecipeEdit = JSON.parse(pending);
            if (edit?.id === target && edit.form) return edit;
          } catch {
            // The last committed form is still available in IndexedDB.
          }
          syncRemove(key(target));
        }
        const edit = await asyncGet<RecipeEdit>(key(target));
        return edit?.id === target && edit.form ? edit : null;
      },
      async save(edit: RecipeEdit, fromNew: boolean) {
        if (!user) return;
        if (fromNew && syncGet(current) !== edit.id) syncSet(current, edit.id);
        writing = edit;
        await asyncSet(key(edit.id), edit);
        if (writing === edit) {
          writing = undefined;
          syncRemove(key(edit.id));
        }
      },
      // A closing WebView may not finish its last IndexedDB transaction.
      flush() {
        if (writing) syncSet(key(writing.id), JSON.stringify(writing));
      },
      detach,
      remove(id: string) {
        detach(id);
        if (writing?.id === id) writing = undefined;
        syncRemove(key(id));
        return asyncDel(key(id));
      },
    };
  },

  // Old installations have one unscoped queue. Only adopt it for the same
  // previously signed-in owner after the server has verified the session.
  async migrateLegacyWorkspace(): Promise<void> {
    const scope = workspaceScope();
    const notes = await asyncGet<{ scope: string }>(IDB_STORAGE_KEYS.NOTES);
    if (notes && notes.scope !== scope) return;
    await Promise.all(Object.values(IDB_STORAGE_KEYS).map(async key => {
      const scoped = key + ":" + scope;
      const legacy = await asyncGet(key);
      if (legacy == null || await asyncGet(scoped) != null) return;
      await asyncSet(scoped, legacy);
      if (await asyncGet(scoped) != null) await asyncDel(key);
    }));
  },

  async clearCachedSnapshots(): Promise<void> {
    await Promise.all(Object.values(IDB_STORAGE_KEYS).map(key => asyncDel(workspaceKey(key))));
  },

  resetMemoryStorageForTests(): void {
    memorySyncStore.clear();
    memoryAsyncStore.clear();
    if (hasLocalStorage()) {
      for (const k of Object.values(SYNC_STORAGE_KEYS)) {
        try {
          localStorage.removeItem(k);
        } catch {
          // ignore
        }
      }
    }
  },
};
