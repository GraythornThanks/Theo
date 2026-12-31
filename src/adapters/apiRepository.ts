import { deviceUnlock } from "./offlineAccess";
import type { QuickNote } from "@/types/notes";
import type { ShoppingChange } from "@/core/kitchen/shoppingPlan";
import type { ParsedBackupResult } from "@/core/kitchen/exporter";
import {
  normalizeServerOrigin,
  storage,
  workspaceScope,
  type PendingMutation,
} from "./storage";
import type {
  ApiTokenRecord,
  BootstrapStatusPayload,
  SessionStatusPayload,
  SyncStatus,
} from "@/types/auth";
import type {
  FridgeItem,
  InviteBootstrapPayload,
  InviteEvent,
  KitchenSettings,
  MealEvent,
  PutAwayShopping,
  Recipe,
  ShoppingItem,
  SpaceSnapshotPayload,
} from "@/types/kitchen";
import type { Habit, HabitDayChange, HabitEditChange, Task, TaskList } from "@/types/planner";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(
    message: string, status: number, code?: string,
    readonly currentTask?: Task, readonly currentHabit?: Habit,
    readonly currentRecord?: Record<string, unknown> | null
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function isConnectionError(error: unknown): boolean {
  return error instanceof ApiError
    ? error.status === 0 || error.status === 408 || error.status >= 500
    : error instanceof TypeError || (error instanceof Error && error.name === "AbortError");
}

export function connectionMessage(error: unknown): string {
  if ((error instanceof ApiError && error.code === "NO_NETWORK") ||
      (typeof navigator !== "undefined" && navigator.onLine === false)) return "设备未联网，请检查网络连接";
  if (error instanceof ApiError && error.message) return error.message;
  return "无法连接服务器，请检查网络或服务器地址";
}

export type DemoDataScope = "all" | "planner" | "kitchen";

export interface SyncStateSnapshot {
  status: SyncStatus;
  pendingCount: number;
  lastError: string | null;
}

type SyncListener = (state: SyncStateSnapshot) => void;
type UnauthorizedHandler = () => void;

interface EditConflict {
  key: string;
  deleting?: boolean;
  label: string;
  day?: string;
  localCount?: number;
  remoteCount?: number;
  habit?: Habit;
  restoreTaskId?: string;
  localTask?: Partial<Task>;
  current: Record<string, unknown> | null;
}

let editConflict: EditConflict | null = null;
// Server timestamps are authoritative. Client clocks can differ from the server.
const recipeVersions = new Map<string, string>();
const ownRecipeVersions = new Map<string, string>();

function observeRecipes(recipes: Recipe[]) {
  recipeVersions.clear();
  for (const recipe of recipes) {
    if (recipe.updatedAt) recipeVersions.set(recipe.id, recipe.updatedAt);
  }
}

function acceptRecipeSave(recipe: Recipe, key: string) {
  if (!recipe.updatedAt) return;
  recipeVersions.set(recipe.id, recipe.updatedAt);
  ownRecipeVersions.set(recipe.id, recipe.updatedAt);
  // A second draft may have been queued while the first was in flight.
  const next = queue.find(entry => entry.key === key);
  if (next?.method === "PUT") {
    next.body = { ...next.body as Recipe, ifCurrent: { updatedAt: recipe.updatedAt } };
  }
}

async function resolveEditConflict(keepLocal: boolean, restoreTask?: Task): Promise<void> {
  const conflict = editConflict;
  if (!conflict || queue[0]?.key !== conflict.key) return;
  if (keepLocal && conflict.restoreTaskId) {
    if (!restoreTask || restoreTask.id !== conflict.restoreTaskId) return;
    queue[0] = { ...queue[0], method: "PUT", taskBase: undefined, body: restoreTask };
  } else if (keepLocal) {
    const body = queue[0].body as { ifCurrent?: Record<string, unknown> };
    const current = conflict.current;
    const base = queue[0].taskBase ?? body.ifCurrent ?? (conflict.key.startsWith("note:") ? { version: null } : undefined);
    const latest = current
      ? Object.fromEntries(Object.keys(base ?? {}).map(k => [k, current[k] ?? null]))
      : undefined;
    if (conflict.day) Object.assign(body, { expectedCount: conflict.remoteCount });
    else if (queue[0].taskBase) queue[0].taskBase = latest;
    else body.ifCurrent = latest;
  } else {
    if (conflict.habit) {
      // A choice about Tuesday must not drop other days' check-ins or settings.
      queue.shift();
      if (isLastHabitWrite(conflict.key)) {
        habitSyncHandler?.(conflict.key.slice(habitKey.length), conflict.habit, false);
      }
    } else if (queue[0].taskBase && !conflict.restoreTaskId) {
      queue.shift();
    } else {
      queue = queue.filter(item => item.key !== conflict.key);
    }
  }
  editConflict = null;
  lastSyncError = null;
  syncStatus = "idle";
  await storage.setSyncQueue([...queue]);
  notifySyncListeners();
  await flushQueue();
}

let queue: PendingMutation[] = [];
let queueHydrated = false;
let queueGeneration = 0;
let needsSessionCheck = false;
// Invalidate a snapshot if an edit starts (and even finishes) during its request.
let writeSequence = 0;
let flushing = false;
let flushPromise: Promise<void> | null = null;
let syncStatus: SyncStatus = "idle";
let lastSyncError: string | null = null;
const syncListeners = new Set<SyncListener>();
let unauthorizedHandler: UnauthorizedHandler | null = null;
let taskConflictHandler: ((id: string, current: Task | null, attempted: Partial<Task>) => void) | null = null;
const habitKey = "planner:habit:";
const habitBulkKey = "planner:habits:bulk";
const putAwayKey = "shopping:put-away";
const reconcileKey = "shopping:reconcile";
const shoppingBarrier = (key: string) => key === putAwayKey || key === reconcileKey || key === "shopping:bulk";
let habitSyncHandler: ((id: string, habit: Habit | null, conflict: boolean) => void) | null = null;

function isLastHabitWrite(key: string): boolean {
  return key.startsWith(habitKey) && !queue.some((item) => item.key === key || item.key === habitBulkKey);
}

function notifySyncListeners(): void {
  const snap: SyncStateSnapshot = {
    status: syncStatus,
    pendingCount: queue.length,
    lastError: lastSyncError,
  };
  for (const fn of syncListeners) {
    try {
      fn(snap);
    } catch {
      // ignore listener errors
    }
  }
}

export function getSyncState(): SyncStateSnapshot {
  return {
    status: syncStatus,
    pendingCount: queue.length,
    lastError: lastSyncError,
  };
}

export function subscribeSyncState(listener: SyncListener): () => void {
  syncListeners.add(listener);
  listener(getSyncState());
  return () => {
    syncListeners.delete(listener);
  };
}

export function setUnauthorizedHandler(fn: UnauthorizedHandler | null): void {
  unauthorizedHandler = fn;
}

export function resolveDefaultServerOrigin(): string {
  return normalizeServerOrigin(import.meta.env.VITE_DEFAULT_SERVER_ORIGIN || "");
}

export function resolveServerOrigin(): string {
  return storage.getServerOrigin() || resolveDefaultServerOrigin();
}

export function resolveApiBaseUrl(): string {
  const origin = resolveServerOrigin();
  if (origin) return `${origin}/api`;
  const envBase =
    typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL).trim().replace(/\/+$/, "")
      : "";
  if (envBase) return envBase;
  return "/api";
}

export function resolveMediaUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const origin = resolveServerOrigin();
  if (!origin) return url;
  return `${origin}${url.startsWith("/") ? url : `/${url}`}`;
}

function buildUrl(path: string): string {
  const base = resolveApiBaseUrl();
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${cleanPath}`;
}

async function requestJson<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const { method = "GET", body, auth = true, headers = {} } = options;
  if (auth && needsSessionCheck && path !== "/auth/session") {
    throw new ApiError("离线模式下此操作需要联网验证，请先同步", 0);
  }
  const reqHeaders: Record<string, string> = { ...headers };
  if (auth) {
    const token = storage.getAuthToken();
    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    }
  }
  let fetchBody: BodyInit | undefined;
  if (body instanceof FormData) {
    fetchBody = body;
  } else if (body !== undefined) {
    reqHeaders["Content-Type"] = "application/json";
    fetchBody = JSON.stringify(body);
  }

  const controller = new AbortController();
  const checking = path === "/auth/session" || path === "/auth/bootstrap";
  const timeout = setTimeout(() => controller.abort(), checking && method === "GET" ? 5000 : method === "GET" ? 15_000 : 45_000);
  let res: Response;
  let data: unknown = null;
  try {
    res = await fetch(buildUrl(path), {
      method, headers: reqHeaders, body: fetchBody, signal: controller.signal,
    });
    if (res.headers.get("content-type")?.includes("application/json")) {
      data = await res.json().catch(() => null);
    }
  } catch (error) {
    if (await deviceUnlock.disconnected()) throw new ApiError("设备未联网，请检查网络连接", 0, "NO_NETWORK");
    throw new ApiError(connectionMessage(error), 0);
  } finally {
    clearTimeout(timeout);
  }

  if (res.status >= 500) throw new ApiError(`服务器暂时不可用（${res.status}），请稍后重试`, res.status);
  if (res.status === 408) throw new ApiError("服务器响应超时，请稍后重试", res.status);
  if (res.ok && data == null && res.status !== 204) {
    throw new ApiError("服务器响应异常，请检查服务器地址", 0);
  }

  if (res.status === 401) {
    if (auth && unauthorizedHandler && reqHeaders.Authorization === `Bearer ${storage.getAuthToken()}`) {
      unauthorizedHandler();
    }
    const errObj = data as { message?: string; code?: string } | null;
    throw new ApiError(
      errObj?.message || "登录状态已失效，请重新登录",
      401,
      errObj?.code || "UNAUTHORIZED"
    );
  }

  if (!res.ok) {
    const errObj = data as { message?: string; detail?: string; code?: string; task?: Task; habit?: Habit; current?: Record<string, unknown> | null } | null;
    const detail = typeof errObj?.detail === "string" ? errObj.detail : undefined;
    const fallback = path === "/space/import" && res.status === 422
      ? "备份内容格式有误，未导入。请检查文件后重试"
      : `请求失败 (${res.status})`;
    throw new ApiError(
      errObj?.message || detail || fallback,
      res.status,
      errObj?.code,
      errObj?.task,
      errObj?.habit,
      errObj?.current
    );
  }

  return data as T;
}

// ── Persistent Serial Coalescing Mutation Queue ───────────────────────────────

export async function hydrateQueueFromStorage(): Promise<PendingMutation[]> {
  if (queueHydrated) return queue;
  const started = queueGeneration;
  const loaded = await storage.getSyncQueue();
  // Concurrent first writes can share the same storage read window.
  if (queueHydrated || started !== queueGeneration) return queue;
  queue = loaded;
  queueHydrated = true;
  if (queue.length > 0 && syncStatus === "idle") {
    syncStatus = "offline";
  }
  notifySyncListeners();
  return queue;
}

// Forget this session in memory. Only explicit logout deletes persisted work.
function detachSyncQueue(): void {
  queueGeneration++;
  queue = [];
  needsSessionCheck = false;
  queueHydrated = false;
  flushing = false;
  flushPromise = null;
  editConflict = null;
  recipeVersions.clear();
  ownRecipeVersions.clear();
  syncStatus = "idle";
  lastSyncError = null;
  notifySyncListeners();
}

export async function clearSyncQueue(): Promise<void> {
  detachSyncQueue();
  queueHydrated = true;
  await storage.setSyncQueue([]);
}

function isGuardedPatch(item: Pick<PendingMutation, "method" | "body">): boolean {
  return item.method === "PATCH" && !!item.body && typeof item.body === "object" && "ifCurrent" in item.body;
}

export async function enqueueMutation(item: {
  key: string;
  method: PendingMutation["method"];
  path: string;
  body?: unknown;
  taskBase?: PendingMutation["taskBase"];
}): Promise<void> {
  const started = queueGeneration;
  // Habit responses are merged independently in refreshSnapshot.
  if (!item.key.startsWith(habitKey) && item.key !== habitBulkKey) writeSequence += 1;
  if (!queueHydrated) {
    await hydrateQueueFromStorage();
  }
  if (started !== queueGeneration) return;
  // Task patches must stay ordered around undo checks and list deletion.
  // Never fold a conditional write into the operation it is checking.
  const taskWrite = item.key.startsWith("planner:task:");
  const listWrite = item.key.startsWith("planner:list:");
  let startIdx = flushing || editConflict ? 1 : 0;
  // An offline transfer consumes shopping rows and creates stock. A later edit
  // or replenishment must not be folded into a write preceding that transfer.
  const transfer = shoppingBarrier(item.key);
  if (!transfer && /^(shopping:|fridge:|kitchen:settings$)/.test(item.key)) {
    for (let index = queue.length - 1; index >= startIdx; index--) {
      if (shoppingBarrier(queue[index].key)) {
        startIdx = index + 1;
        break;
      }
    }
  }
  // Habit commands are ordered, including deletion, restore and bulk import.
  const habitWrite = item.key.startsWith(habitKey) || item.key === habitBulkKey;
  // Each note edit references the exact version created by the previous edit.
  const existingIdx = item.key.startsWith("note:") || habitWrite || transfer ? -1 : taskWrite || listWrite
    ? queue.length - 1
    : queue.findIndex((entry, idx) => idx >= startIdx && entry.key === item.key);
  const nextEntry: PendingMutation = {
    id: `mut_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    key: item.key,
    method: item.method,
    path: item.path,
    body: item.body,
    taskBase: item.taskBase,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };

  const existing = queue[existingIdx];
  if (
    existingIdx >= startIdx && existing.key === item.key &&
    !isGuardedPatch(item) && !isGuardedPatch(existing) &&
    (existing.method === "PUT" || Boolean(existing.taskBase) === Boolean(item.taskBase)) &&
    !(listWrite && existing.method === "DELETE")
  ) {
    const shouldMergePatch =
      (existing.method === "PATCH" || (taskWrite && existing.method === "PUT")) &&
      item.method === "PATCH" &&
      existing.body !== null &&
      typeof existing.body === "object" &&
      !Array.isArray(existing.body) &&
      item.body !== null &&
      typeof item.body === "object" &&
      !Array.isArray(item.body);

    // Only the first precondition describes the server state before this
    // series of offline edits (including creation followed by editing).
    if (existing.method === "PUT" && item.method === "PUT" && item.body && typeof item.body === "object"
        && "ifCurrent" in item.body) {
      item.body = { ...item.body, ifCurrent: (existing.body as { ifCurrent?: unknown })?.ifCurrent };
    }
    queue[existingIdx] = {
      ...existing,
      method: shouldMergePatch ? existing.method : item.method,
      taskBase: existing.method === "PATCH" && item.taskBase
        ? { ...item.taskBase, ...existing.taskBase }
        : undefined,
      path: item.path,
      body: shouldMergePatch
        ? {
            ...(existing.body as Record<string, unknown>),
            ...(item.body as Record<string, unknown>),
          }
        : item.body,
    };
  } else {
    queue.push(nextEntry);
  }

  await storage.setSyncQueue([...queue]);
  if (started !== queueGeneration) return;
  if (needsSessionCheck || (typeof navigator !== "undefined" && navigator.onLine === false)) {
    syncStatus = "offline";
    lastSyncError = "变更已暂存本机，联网后自动同步";
  }
  notifySyncListeners();
  void flushQueue();
}

export function flushQueue(): Promise<void> {
  if (editConflict || needsSessionCheck || (typeof navigator !== "undefined" && navigator.onLine === false)) return Promise.resolve();
  const started = queueGeneration;
  const scope = workspaceScope();
  if (flushPromise) return flushPromise;
  flushPromise = (async () => {
    if (!queueHydrated) {
      await hydrateQueueFromStorage();
    }
    if (started !== queueGeneration || scope !== workspaceScope()) return;
    if (queue.length === 0) {
      if (syncStatus === "syncing" || syncStatus === "offline" || syncStatus === "error") {
        lastSyncError = null;
        syncStatus = "idle";
        notifySyncListeners();
      }
      return;
    }
    if (!storage.getAuthToken()) {
      return;
    }

    flushing = true;
    syncStatus = "syncing";
    lastSyncError = null;
    notifySyncListeners();

    try {
      while (queue.length > 0 && started === queueGeneration && !needsSessionCheck && scope === workspaceScope()) {
        const current = queue[0];
        try {
          const result = await requestJson<{ habit?: Habit; recipe?: Recipe }>(current.path, {
            method: current.method,
            body: current.taskBase
              ? { ...current.body as Partial<Task>, ifCurrent: current.taskBase }
              : current.body,
            auth: true,
          });
          if (started !== queueGeneration || scope !== workspaceScope()) return;
          if (queue[0] !== current) continue;
          queue.shift();
          if (result?.recipe) acceptRecipeSave(result.recipe, current.key);
          if (result?.habit && isLastHabitWrite(current.key)) {
            habitSyncHandler?.(current.key.slice(habitKey.length), result.habit, false);
          }
          await storage.setSyncQueue([...queue]);
          notifySyncListeners();
        } catch (err) {
          if (started !== queueGeneration || scope !== workspaceScope()) return;
          if (queue[0] !== current) continue;
          if (err instanceof ApiError) {
            const deletedTask = current.taskBase && err.status === 404 && current.key.startsWith("planner:task:");
            if (err.code === "EDIT_CONFLICT" || deletedTask || (current.taskBase && err.code === "TASK_CHANGED") ||
                (err.code === "HABIT_CHANGED" && current.method === "PATCH" && err.currentHabit)) {
              const body = (current.body ?? {}) as Record<string, unknown>;
              const day = err.currentHabit && body.action === "set" ? String(body.day) : undefined;
              editConflict = {
                key: current.key,
                deleting: current.method === "DELETE",
                day,
                habit: err.currentHabit,
                localTask: current.taskBase ? body as Partial<Task> : undefined,
                restoreTaskId: deletedTask ? current.key.slice("planner:task:".length) : undefined,
                localCount: day ? Number(body.count) : undefined,
                remoteCount: day ? err.currentHabit?.log[day] ?? 0 : undefined,
                label: current.key.startsWith("note:")
                  ? String(body.text || err.currentRecord?.text || "随手记").slice(0, 40)
                  : String(body.title || body.standardName || err.currentHabit?.name || err.currentTask?.title || "当前内容"),
                current: err.currentHabit ? { ...err.currentHabit } : err.currentTask ? { ...err.currentTask } : err.currentRecord ?? null,
              };
              syncStatus = "error";
              lastSyncError = err.message;
              notifySyncListeners();
              return;
            }
            if (isConnectionError(err)) {
              current.attempts++;
              await storage.setSyncQueue([...queue]);
              if (started !== queueGeneration) return;
              syncStatus = "offline";
              lastSyncError = err.message + "，变更已暂存本机";
              notifySyncListeners();
              return;
            }
            if (err.status === 401 || err.status === 403 || err.status === 429) {
              syncStatus = "error";
              lastSyncError = err.message;
              notifySyncListeners();
              return;
            }
            if (err.status >= 400 && err.status < 500) {
              // Drop malformed client mutation so it does not block subsequent writes
              queue.shift();
              if ((err.code === "HABIT_DELETED" || err.code === "HABIT_CHANGED") && isLastHabitWrite(current.key)) {
                habitSyncHandler?.(current.key.slice(habitKey.length), err.currentHabit ?? null, true);
              }
              if (current.key.startsWith("planner:task:") && isGuardedPatch(current) &&
                  (err.status === 404 || err.code === "TASK_CHANGED")) {
                const { ifCurrent, ...patch } = current.body as Partial<Task> & { ifCurrent: Partial<Task> };
                // A carryover and its dates belong together. For example, a rejected
                // move can mean the task was already ignored on another device.
                const attempted = "carryoverIgnored" in ifCurrent ? { ...ifCurrent, ...patch } : patch;
                taskConflictHandler?.(current.key.slice("planner:task:".length), err.currentTask ?? null, attempted);
              }
              await storage.setSyncQueue([...queue]);
              syncStatus = "error";
              lastSyncError = err.message;
              notifySyncListeners();
              continue;
            }
          }
          // Network error / offline: retain in queue
          current.attempts += 1;
          await storage.setSyncQueue([...queue]);
          syncStatus = "offline";
          lastSyncError = "网络不可用，变更已暂存本地队列";
          notifySyncListeners();
          return;
        }
      }
      // A rejected write may have been removed from the queue. An empty
      // queue alone does not imply that the server accepted every change.
      if (started === queueGeneration && !lastSyncError && !queue.length) {
        syncStatus = "synced";
        notifySyncListeners();
      }
    } finally {
      if (started === queueGeneration) flushing = false;
    }
  })().finally(() => {
    if (started === queueGeneration) flushPromise = null;
  });
  return flushPromise;
}

// ── Repository API Methods ────────────────────────────────────────────────────

export const apiRepository = {
  resolveServerOrigin,
  resolveApiBaseUrl,
  resolveMediaUrl,
  getAuthToken(): string {
    return storage.getAuthToken();
  },
  hasCachedSession(): boolean {
    return Boolean(storage.getAuthToken() && storage.getAuthUser());
  },
  enqueueMutation,
  flushQueue,
  hydrateQueueFromStorage,
  clearSyncQueue,
  detachSyncQueue,
  requireSessionCheck(required: boolean) { needsSessionCheck = required; },
  getSyncState,
  getWriteSequence: () => writeSequence,
  observeRecipes,
  recipeVersion: (id: string) => recipeVersions.get(id),
  isOwnVersion: (id: string, version: string) => ownRecipeVersions.get(id) === version,
  getEditConflict: () => editConflict,
  resolveEditConflict,
  subscribeSyncState,
  setUnauthorizedHandler,
  setTaskConflictHandler(fn: typeof taskConflictHandler) {
    taskConflictHandler = fn;
  },
  setHabitSyncHandler(fn: typeof habitSyncHandler) {
    habitSyncHandler = fn;
  },

  // Auth
  checkBootstrap(): Promise<BootstrapStatusPayload> {
    return requestJson<BootstrapStatusPayload>("/auth/bootstrap", { auth: false });
  },

  bootstrapOwner(payload: {
    setupKey: string;
    username: string;
    password: string;
    deviceLabel?: string;
  }): Promise<SpaceSnapshotPayload> {
    return requestJson<SpaceSnapshotPayload>("/auth/bootstrap", {
      method: "POST",
      body: payload,
      auth: false,
    });
  },

  resolveSession(): Promise<SessionStatusPayload> {
    return requestJson<SessionStatusPayload>("/auth/session", { auth: true });
  },

  loginWithPassword(payload: {
    username: string;
    password: string;
    deviceLabel?: string;
  }): Promise<SpaceSnapshotPayload> {
    return requestJson<SpaceSnapshotPayload>("/auth/login", {
      method: "POST",
      body: payload,
      auth: false,
    });
  },

  loginWithToken(accessToken: string): Promise<SpaceSnapshotPayload> {
    return requestJson<SpaceSnapshotPayload>("/auth/login", {
      method: "POST",
      body: { accessToken },
      auth: false,
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>("/auth/logout", {
      method: "POST",
      auth: true,
    });
  },

  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>("/auth/password", {
      method: "PUT",
      body: payload,
    });
  },

  listApiTokens(): Promise<{ ok: boolean; apiTokens: ApiTokenRecord[] }> {
    return requestJson("/auth/tokens");
  },

  createApiToken(payload: {
    name: string;
    expiresInDays?: number;
  }): Promise<{
    ok: boolean;
    rawToken: string;
    tokenInfo: ApiTokenRecord;
    apiTokens: ApiTokenRecord[];
  }> {
    return requestJson("/auth/tokens", { method: "POST", body: payload });
  },

  revokeApiToken(tokenId: string): Promise<{ ok: boolean; apiTokens: ApiTokenRecord[] }> {
    return requestJson(`/auth/tokens/${encodeURIComponent(tokenId)}`, {
      method: "DELETE",
    });
  },

  issueDownloadTicket(): Promise<{
    ok: boolean;
    ticket: string;
    expiresInSeconds: number;
    message?: string;
  }> {
    return requestJson("/auth/download-ticket", { method: "POST" });
  },

  // Space Snapshot & Demo Data
  fetchSnapshot(): Promise<SpaceSnapshotPayload> {
    return requestJson<SpaceSnapshotPayload>("/space/snapshot");
  },

  fetchUpdates(since: number): Promise<SpaceSnapshotPayload | { unchanged: true; revision: number }> {
    return requestJson(`/space/snapshot?since=${since}`);
  },

  async importBackup(data: ParsedBackupResult, updateExisting = false) {
    const token = storage.getAuthToken();
    await flushQueue();
    if (!token || token !== storage.getAuthToken()) throw new Error("请重新登录后导入");
    if (queue.length || lastSyncError) throw new Error("还有变更未成功同步，请先检查同步状态再导入");
    const result = await requestJson<{
      snapshot: SpaceSnapshotPayload;
      counts: { added: number; kept: number; updated: number };
    }>("/space/import", { method: "POST", body: { ...data, updateExisting } });
    if (token !== storage.getAuthToken()) throw new Error("登录状态已变化，请重新登录");
    return result;
  },

  async clearDemoData(scope: DemoDataScope = "all"): Promise<SpaceSnapshotPayload> {
    await flushQueue();
    return requestJson<SpaceSnapshotPayload>("/space/demo/clear", {
      method: "POST",
      body: { scope },
    });
  },

  async restoreDemoData(scope: DemoDataScope = "all"): Promise<SpaceSnapshotPayload> {
    await flushQueue();
    return requestJson<SpaceSnapshotPayload>("/space/demo/restore", {
      method: "POST",
      body: { scope },
    });
  },

  // Media
  uploadMediaFile(file: Blob, filename = "upload.jpg"): Promise<{
    ok: boolean;
    filename: string;
    url: string;
    sizeBytes: number;
    sha256: string;
  }> {
    const form = new FormData();
    form.append("file", file, filename);
    return requestJson("/media", { method: "POST", body: form });
  },

  uploadMediaDataUrl(dataUrl: string): Promise<{
    ok: boolean;
    filename: string;
    url: string;
    sizeBytes: number;
    sha256: string;
  }> {
    return requestJson("/media", { method: "POST", body: { dataUrl } });
  },

  // Planner
  savePlannerLists(lists: TaskList[]): Promise<void> {
    return enqueueMutation({
      key: "planner:lists",
      method: "PUT",
      path: "/planner/lists",
      body: { lists },
    });
  },

  upsertPlannerList(list: TaskList): Promise<void> {
    return enqueueMutation({
      key: `planner:list:${list.id}`,
      method: "PUT",
      path: `/planner/lists/${encodeURIComponent(list.id)}`,
      body: list,
    });
  },

  deletePlannerList(listId: string): Promise<void> {
    return enqueueMutation({
      key: `planner:list:${listId}`,
      method: "DELETE",
      path: `/planner/lists/${encodeURIComponent(listId)}`,
    });
  },

  upsertPlannerTask(task: Task): Promise<void> {
    return enqueueMutation({
      key: `planner:task:${task.id}`,
      method: "PUT",
      path: `/planner/tasks/${encodeURIComponent(task.id)}`,
      body: task,
    });
  },

  patchPlannerTask(
    taskId: string, patch: Partial<Task>, ifCurrent?: Partial<Task>, taskBase?: PendingMutation["taskBase"],
  ): Promise<void> {
    return enqueueMutation({
      key: `planner:task:${taskId}`,
      method: "PATCH",
      path: `/planner/tasks/${encodeURIComponent(taskId)}`,
      body: ifCurrent ? { ...patch, ifCurrent } : patch,
      taskBase,
    });
  },

  deletePlannerTask(taskId: string): Promise<void> {
    return enqueueMutation({
      key: `planner:task:${taskId}`,
      method: "DELETE",
      path: `/planner/tasks/${encodeURIComponent(taskId)}`,
    });
  },

  bulkPlannerTasks(tasks: Task[], mode: "merge" | "replace" = "merge"): Promise<void> {
    return enqueueMutation({
      key: "planner:tasks:bulk",
      method: "POST",
      path: "/planner/tasks/bulk",
      body: { mode, tasks },
    });
  },

  createPlannerHabit(habit: Habit, restoreOf?: string): Promise<void> {
    return enqueueMutation({
      key: `planner:habit:${habit.id}`,
      method: "PUT",
      path: `/planner/habits/${encodeURIComponent(habit.id)}`,
      body: restoreOf ? { ...habit, restoreOf } : habit,
    });
  },

  patchPlannerHabit(habitId: string, change: HabitDayChange | HabitEditChange): Promise<void> {
    return enqueueMutation({
      key: `planner:habit:${habitId}`,
      method: "PATCH",
      path: `/planner/habits/${encodeURIComponent(habitId)}`,
      body: change,
    });
  },

  deletePlannerHabit(habitId: string, operationId: string): Promise<void> {
    return enqueueMutation({
      key: `planner:habit:${habitId}`,
      method: "DELETE",
      path: `/planner/habits/${encodeURIComponent(habitId)}?operationId=${encodeURIComponent(operationId)}`,
    });
  },

  bulkPlannerHabits(
    habits: Habit[],
    mode: "merge" | "replace" = "replace"
  ): Promise<void> {
    return enqueueMutation({
      key: habitBulkKey,
      method: "POST",
      path: "/planner/habits/bulk",
      body: { mode, habits },
    });
  },

  resetPlannerDemo(): Promise<{
    ok: boolean;
    plannerLists: TaskList[];
    plannerTasks: Task[];
    plannerHabits: Habit[];
  }> {
    return requestJson("/planner/reset-demo", { method: "POST" });
  },

  // Private notes
  saveNote(note: QuickNote, previous?: QuickNote) {
    return enqueueMutation({
      key: "note:" + note.id, method: "PUT", path: "/notes/" + encodeURIComponent(note.id),
      body: { ...note, ifCurrent: previous ? { version: previous.version } : undefined },
    });
  },

  deleteNote(note: QuickNote) {
    return enqueueMutation({
      key: "note:" + note.id, method: "DELETE", path: "/notes/" + encodeURIComponent(note.id),
      body: { ifCurrent: { version: note.version } },
    });
  },

  // Recipes
  upsertRecipe(recipe: Recipe): Promise<void> {
    const updatedAt = recipeVersions.get(recipe.id);
    return enqueueMutation({
      key: `recipe:${recipe.id}`,
      method: "PUT",
      path: `/recipes/${encodeURIComponent(recipe.id)}`,
      body: updatedAt ? { ...recipe, ifCurrent: { updatedAt } } : recipe,
    });
  },

  deleteRecipe(recipeId: string): Promise<void> {
    return enqueueMutation({
      key: `recipe:${recipeId}`,
      method: "DELETE",
      path: `/recipes/${encodeURIComponent(recipeId)}`,
    });
  },

  saveRecipeTags(tags: string[]): Promise<void> {
    return enqueueMutation({
      key: "recipes:tags",
      method: "PUT",
      path: "/recipes/tags",
      body: { tags },
    });
  },

  bulkRecipes(
    recipes: Recipe[],
    mode: "replace" | "append" | "upsert" = "upsert"
  ): Promise<void> {
    return enqueueMutation({
      key: "recipes:bulk",
      method: "POST",
      path: "/recipes/bulk",
      body: { mode, recipes },
    });
  },

  // Events
  async shareEvent(eventId: string): Promise<{ inviteToken: string }> {
    await flushQueue();
    if (queue.length) throw new Error("请等待聚餐同步完成后再分享");
    return requestJson(`/events/${encodeURIComponent(eventId)}/invite`, { method: "POST" });
  },

  revokeEventInvite(eventId: string): Promise<{ ok: boolean }> {
    return requestJson(`/events/${encodeURIComponent(eventId)}/invite`, { method: "DELETE" });
  },

  async changeEventStatus(eventId: string, status: MealEvent["status"]): Promise<{ event: MealEvent }> {
    await flushQueue();
    if (queue.length) throw new Error("请等待聚餐同步完成后再修改状态");
    return requestJson(`/events/${encodeURIComponent(eventId)}/status`, {
      method: "PATCH",
      body: { status },
    });
  },

  upsertEvent(event: MealEvent, before?: MealEvent): Promise<void> {
    return enqueueMutation({
      key: `event:${event.id}`,
      method: "PUT",
      path: `/events/${encodeURIComponent(event.id)}`,
      body: before ? { ...event, ifCurrent: {
        orderedDishes: before.orderedDishes,
        title: before.title,
        mealDate: before.mealDate,
        mealSlot: before.mealSlot,
        status: before.status,
        headcount: before.headcount,
      } } : event,
    });
  },

  deleteEvent(eventId: string): Promise<void> {
    return enqueueMutation({
      key: `event:${eventId}`,
      method: "DELETE",
      path: `/events/${encodeURIComponent(eventId)}`,
    });
  },

  setActiveEvent(activeEventId: string): Promise<void> {
    return enqueueMutation({
      key: "events:active",
      method: "PUT",
      path: "/events/active",
      body: { activeEventId },
    });
  },

  // Kitchen (Fridge, Shopping, Settings)
  upsertFridgeItem(item: FridgeItem, before?: FridgeItem): Promise<void> {
    return enqueueMutation({
      key: `fridge:${item.id}`,
      method: "PUT",
      path: `/kitchen/fridge/${encodeURIComponent(item.id)}`,
      body: before ? { ...item, ifCurrent: {
        standardName: before.standardName,
        note: before.note ?? null,
        quantity: before.quantity ?? null,
        unit: before.unit ?? null,
        urgent: before.urgent,
        zone: before.zone,
        expireDate: before.expireDate ?? null,
      } } : item,
    });
  },

  deleteFridgeItem(itemId: string): Promise<void> {
    return enqueueMutation({
      key: `fridge:${itemId}`,
      method: "DELETE",
      path: `/kitchen/fridge/${encodeURIComponent(itemId)}`,
    });
  },

  upsertShoppingItem(item: ShoppingItem, before?: ShoppingItem): Promise<void> {
    return enqueueMutation({
      key: `shopping:${item.id}`,
      method: "PUT",
      path: `/kitchen/shopping/${encodeURIComponent(item.id)}`,
      body: before ? { ...item, ifCurrent: {
        checked: before.checked,
        standardName: before.standardName,
        displayAmount: before.displayAmount,
        isStaple: before.isStaple,
        sources: before.sources,
      } } : item,
    });
  },

  deleteShoppingItem(itemId: string): Promise<void> {
    return enqueueMutation({
      key: `shopping:${itemId}`,
      method: "DELETE",
      path: `/kitchen/shopping/${encodeURIComponent(itemId)}`,
    });
  },

  bulkFridgeItems(
    items: FridgeItem[],
    mode: "upsert" | "replace" = "replace"
  ): Promise<void> {
    return enqueueMutation({
      key: "fridge:bulk",
      method: "POST",
      path: "/kitchen/fridge/bulk",
      body: { mode, items },
    });
  },

  reconcileShopping(changes: ShoppingChange[]): Promise<void> {
    if (!changes.length) return Promise.resolve();
    return enqueueMutation({
      key: reconcileKey, method: "POST", path: "/kitchen/shopping/reconcile", body: changes,
    });
  },

  bulkShoppingItems(
    items: ShoppingItem[],
    mode: "upsert" | "replace" = "replace"
  ): Promise<void> {
    return enqueueMutation({
      key: "shopping:bulk",
      method: "POST",
      path: "/kitchen/shopping/bulk",
      body: { mode, items },
    });
  },

  async putAwayShopping(payload: PutAwayShopping) {
    const token = storage.getAuthToken();
    const path = "/kitchen/shopping/put-away";
    await flushQueue();
    if (token !== storage.getAuthToken()) throw new Error("登录状态已变化");
    if (!queue.length) {
      try {
        const result = await requestJson<{ ok: boolean; stockedIds: string[]; fridgeItems: FridgeItem[] }>(
          path, { method: "POST", body: payload },
        );
        if (!result?.ok || !Array.isArray(result.stockedIds) || !Array.isArray(result.fridgeItems)) {
          throw new ApiError("入库结果异常，请刷新清单", 502);
        }
        writeSequence += 1;
        return result;
      } catch (err) {
        if (err instanceof ApiError || token !== storage.getAuthToken()) throw err;
      }
    }
    await enqueueMutation({ key: putAwayKey, method: "POST", path, body: payload });
    return null;
  },

  patchKitchenSettings(
    patch: Partial<KitchenSettings>
  ): Promise<void> {
    return enqueueMutation({
      key: "kitchen:settings",
      method: "PATCH",
      path: "/kitchen/settings",
      body: patch,
    });
  },

  // Public Invite (Zero-trust guest endpoints)
  enterInvite(token: string, eventId: string): Promise<InviteBootstrapPayload> {
    return requestJson(`/invite?${new URLSearchParams({ eventId })}`, {
      auth: false,
      headers: { "X-Invite-Token": token },
    });
  },

  mutateInviteOrder(payload: {
    inviteToken: string;
    eventId: string;
    op: "orderOrSecond";
    recipeId: string;
    orderedBy: string;
  }): Promise<{ ok: boolean; message?: string; event?: InviteEvent }> {
    return requestJson("/invite/orders", {
      method: "POST",
      body: payload,
      auth: false,
    });
  },

  addInviteTaboo(payload: {
    inviteToken: string;
    eventId: string;
    tabooRule: string;
  }): Promise<{ ok: boolean; message?: string }> {
    return requestJson("/invite/taboos", {
      method: "POST",
      body: payload,
      auth: false,
    });
  },
};
