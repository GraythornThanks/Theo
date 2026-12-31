import { useSyncExternalStore } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiRepository, ApiError, connectionMessage, isConnectionError, resolveDefaultServerOrigin, type DemoDataScope } from "@/adapters/apiRepository";
import { deviceUnlock, eligibleOfflineAccess, recordOnlineSync } from "@/adapters/offlineAccess";
import { applyThemeToDocument, normalizeServerOrigin, storage, SYNC_STORAGE_KEYS, workspaceScope } from "@/adapters/storage";
import type {
  AccountUser,
  ApiTokenRecord,
  AuthType,
  SyncStatus,
  UserRole,
} from "@/types/auth";
import type { SpaceSnapshotPayload } from "@/types/kitchen";
import { useKitchenStore } from "./kitchenStore";
import { useNoteStore } from "./noteStore";
import { usePlannerStore } from "./plannerStore";
import { useRecipeStore } from "./recipeStore";
import { useTimerStore } from "./timerStore";
import { toast } from "./toastStore";

interface AuthStoreState {
  authenticated: boolean;
  needsBootstrap: boolean;
  initialized: boolean;
  loading: boolean;
  user: AccountUser | null;
  role: UserRole;
  authType: AuthType | null;
  serverOrigin: string;
  syncStatus: SyncStatus;
  offlineSession: boolean;
  offlineAvailableAt: number | null;
  unlockOffline: () => Promise<void>;
  revision?: number;
  lastSyncedAt: number | null;
  pendingMutations: number;
  lastSyncError: string | null;
  friendTaboos: string[];
  dinerNickname: string;
  apiTokens: ApiTokenRecord[];
  // Actions
  initApp: () => Promise<void>;
  probeBootstrap: () => Promise<boolean>;
  bootstrapOwner: (params: {
    setupKey: string;
    username: string;
    password: string;
    deviceLabel?: string;
  }) => Promise<SpaceSnapshotPayload>;
  login: (params: {
    username: string;
    password: string;
    deviceLabel?: string;
  }) => Promise<SpaceSnapshotPayload>;
  loginByToken: (accessToken: string) => Promise<SpaceSnapshotPayload>;
  logout: () => Promise<boolean>;
  setServerOrigin: (origin: string) => Promise<string>;
  refreshSnapshot: (successMessage?: string) => Promise<boolean>;
  setDinerNickname: (name: string) => void;
  hydrateFromSnapshot: (payload: SpaceSnapshotPayload) => void;
  // Security & Account Management
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; message?: string }>;
  refreshSecurityLists: () => Promise<void>;
  createApiToken: (name: string, expiresInDays?: number) => Promise<{ ok: boolean; rawToken?: string; message?: string }>;
  revokeApiToken: (tokenId: string) => Promise<boolean>;
  // Demo Data Management
  clearDemoData: (scope?: DemoDataScope) => Promise<boolean>;
  restoreDemoData: (scope?: DemoDataScope) => Promise<boolean>;
  // Friend Taboos
  addFriendTaboo: (rule: string) => Promise<boolean>;
  removeFriendTaboo: (rule: string) => Promise<void>;
  clearPersonTaboos: (person: string) => Promise<void>;
}

function hydrateAllDomainStores(payload: SpaceSnapshotPayload): void {
  useNoteStore.getState().hydrate(payload.user.id, payload.notes);
  usePlannerStore.getState().hydrateFromSnapshot({
    plannerInitialized: payload.plannerInitialized,
    plannerLists: payload.plannerLists,
    plannerTasks: payload.plannerTasks,
    plannerHabits: payload.plannerHabits,
  });
  useRecipeStore.getState().hydrateFromSnapshot({
    recipes: payload.recipes,
    tags: payload.tags,
    recipeTags: payload.recipeTags,
  });
  useKitchenStore.getState().hydrateFromSnapshot(payload);
}

let listenersWired = false;

type UseBoundClientStore<T> = {
  (): T;
  <U>(selector: (state: T) => U): U;
} & StoreApi<T>;

const authStoreApi = createStore<AuthStoreState>((set, get) => {
  let refreshing: { token: string; request: Promise<boolean> } | null = null;
  let generation = 0;
  let initialization = 0;

  function clearWorkspace(keepTimers = false) {
    generation += 1;
    refreshing = null;
    apiRepository.detachSyncQueue();
    set({
      offlineSession: false,
      offlineAvailableAt: null,
      authenticated: false,
      user: null,
      role: "guest",
      authType: null,
      friendTaboos: [],
      apiTokens: [],
      syncStatus: "idle",
      lastSyncedAt: null,
      revision: undefined,
      pendingMutations: 0,
      lastSyncError: null,
    });
    useNoteStore.getState().resetStore();
    usePlannerStore.getState().resetStore();
    useRecipeStore.getState().resetStore();
    useKitchenStore.getState().resetStore();
    if (!keepTimers) useTimerStore.getState().resetStore();
  }

  function invalidateSession() {
    storage.clearAuthStorage();
    clearWorkspace();
    set({ lastSyncError: "登录状态已失效，请重新登录。未同步的修改会为原账号保留" });
  }

  async function restoreLocal(user: AccountUser) {
    const [planner, kitchen, , pending] = await Promise.all([
      usePlannerStore.getState().loadCached(),
      useKitchenStore.getState().loadCached(),
      useNoteStore.getState().loadCached(user.id),
      apiRepository.hydrateQueueFromStorage(),
    ]);
    apiRepository.observeRecipes(useRecipeStore.getState().recipes);
    return { complete: planner && kitchen && useRecipeStore.getState().loaded, pending: pending.length };
  }

  // An expired session can still own unsent work. Don't replace that local
  // snapshot with a login response taken before the pending writes.
  async function acceptLogin(payload: SpaceSnapshotPayload) {
    if (!payload.authenticated || payload.role !== "owner" || payload.user?.role !== "owner" || !payload.token) {
      throw new Error("仅主理人可访问这个空间");
    }
    apiRepository.detachSyncQueue();
    storage.setAuthToken(payload.token);
    storage.setAuthUser(payload.user);
    storage.setAuthRole(payload.role);
    storage.setAuthType(payload.authType ?? "session");
    const pending = await apiRepository.hydrateQueueFromStorage();
    if (!pending.length) {
      get().hydrateFromSnapshot(payload);
      return;
    }
    await restoreLocal(payload.user);
    generation++;
    set({
      authenticated: true, needsBootstrap: false, user: payload.user, role: "owner",
      authType: payload.authType, revision: undefined, offlineSession: false, offlineAvailableAt: null,
      friendTaboos: useKitchenStore.getState().friendTaboos,
    });
    await get().refreshSnapshot();
  }

  if (!listenersWired) {
    listenersWired = true;
    apiRepository.subscribeSyncState((snap) => {
      if (snap.lastError && !snap.pendingCount && snap.status === "error") {
        set({ revision: undefined });
        toast(snap.lastError, "error");
      }
      set({
        syncStatus: snap.status,
        pendingMutations: snap.pendingCount,
        lastSyncError: snap.lastError,
      });
    });
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (event) => {
        if (!get().authenticated) return;
        if (event.key === null || event.key === SYNC_STORAGE_KEYS.AUTH_TOKEN ||
            event.key === SYNC_STORAGE_KEYS.SERVER_ORIGIN) clearWorkspace();
      });
    }
    apiRepository.setUnauthorizedHandler(() => {
      if (!get().authenticated) return;
      invalidateSession();
    });
  }

  return {
    authenticated: false,
    needsBootstrap: false,
    initialized: false,
    loading: false,
    user: null,
    role: "guest",
    authType: null,
    serverOrigin: apiRepository.resolveServerOrigin(),
    offlineSession: false,
    offlineAvailableAt: null,
    syncStatus: "idle",
    lastSyncedAt: null,
    pendingMutations: 0,
    lastSyncError: null,
    friendTaboos: [],
    dinerNickname: storage.getInviteNickname(),
    apiTokens: [],

    hydrateFromSnapshot: (payload) => {
      if (!payload.authenticated || payload.role !== "owner" || payload.user?.role !== "owner") {
        throw new Error("仅主理人可访问这个空间");
      }
      if (payload.token) {
        storage.setAuthToken(payload.token);
      }
      if (payload.user) {
        storage.setAuthUser(payload.user);
      }
      storage.setAuthRole(payload.role);
      storage.setAuthType(payload.authType ?? "session");

      generation += 1;
      apiRepository.observeRecipes(payload.recipes ?? []);
      hydrateAllDomainStores(payload);
      recordOnlineSync(payload.expiresAt, Array.isArray(payload.notes));

      set({
        authenticated: true,
        needsBootstrap: false,
        user: payload.user,
        role: payload.role,
        authType: payload.authType ?? "session",
        friendTaboos: payload.friendTaboos ?? payload.kitchenSettings?.friendTaboos ?? [],
        syncStatus: "synced",
        offlineSession: false,
        offlineAvailableAt: null,
        revision: payload.revision,
        lastSyncedAt: Date.now(),
        lastSyncError: null,
      });
    },

    initApp: async () => {
      applyThemeToDocument(storage.getTheme());
      const init = ++initialization;
      const attempt = ++generation;
      const token = storage.getAuthToken();
      const previous = storage.getAuthUser();
      const current = () => generation === attempt && storage.getAuthToken() === token;
      set({ loading: true, serverOrigin: apiRepository.resolveServerOrigin(), offlineAvailableAt: null, lastSyncError: null });
      try {
        const session = await apiRepository.resolveSession();
        if (!current()) return;
        if (!session.authenticated || session.role !== "owner" || session.user?.role !== "owner" ||
            !token || (previous && previous.id !== session.user.id)) {
          if (token) invalidateSession();
          else clearWorkspace();
          set({ needsBootstrap: Boolean(session.needsBootstrap) });
          return;
        }
        if (previous && storage.getAuthRole() === "owner") await storage.migrateLegacyWorkspace();
        if (!current()) return;
        storage.setAuthToken(token);
        storage.setAuthUser(session.user);
        storage.setAuthRole("owner");
        if (session.authType) storage.setAuthType(session.authType);
        apiRepository.detachSyncQueue();
        await restoreLocal(session.user);
        if (!current()) return;
        set({
          authenticated: true, needsBootstrap: false, user: session.user, role: "owner",
          authType: session.authType ?? storage.getAuthType(), offlineSession: false,
          friendTaboos: session.friendTaboos ?? [], revision: undefined,
        });
        await get().refreshSnapshot();
      } catch (err) {
        if (!current()) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          invalidateSession();
        } else {
          const unreachable = isConnectionError(err);
          clearWorkspace(unreachable && !!token);
          set({
            syncStatus: unreachable ? "offline" : "error",
            lastSyncError: unreachable ? connectionMessage(err) : "无法验证登录状态，请稍后重试",
            offlineAvailableAt: unreachable ? eligibleOfflineAccess()?.verifiedAt ?? null : null,
          });
        }
      } finally {
        if (init === initialization) set({ initialized: true, loading: false });
      }
    },

    unlockOffline: async () => {
      const access = eligibleOfflineAccess();
      const user = storage.getAuthUser();
      const token = storage.getAuthToken();
      if (get().loading || get().authenticated || !access || !user || get().offlineAvailableAt !== access.verifiedAt) {
        throw new Error("离线解锁不可用，请先联网验证一次");
      }
      const attempt = generation;
      const valid = () => generation === attempt && token === storage.getAuthToken() &&
        workspaceScope() === access.scope && eligibleOfflineAccess()?.verifiedAt === access.verifiedAt;
      set({ loading: true });
      try {
        if (!await deviceUnlock.verify()) throw new Error("未通过系统验证，可重新解锁");
        if (!valid()) throw new Error("登录状态已变化，请重新联网验证");
        apiRepository.detachSyncQueue();
        apiRepository.requireSessionCheck(true);
        const { complete, pending } = await restoreLocal(user);
        if (!valid() || !complete || (access.hasNotes && !useNoteStore.getState().supported)) {
          clearWorkspace();
          throw new Error("本机数据不完整，请联网同步后再试");
        }
        set({
          authenticated: true, user, role: "owner", authType: storage.getAuthType(),
          needsBootstrap: false, offlineSession: true, offlineAvailableAt: null,
          friendTaboos: useKitchenStore.getState().friendTaboos, pendingMutations: pending,
          revision: undefined, lastSyncedAt: access.verifiedAt, syncStatus: "offline", lastSyncError: null,
        });
      } finally {
        set({ loading: false });
      }
    },

    probeBootstrap: async () => {
      try {
        const res = await apiRepository.checkBootstrap();
        const needs = Boolean(res.needsBootstrap);
        set({ needsBootstrap: needs, lastSyncError: null, syncStatus: "idle" });
        return needs;
      } catch (err) {
        set({ lastSyncError: connectionMessage(err), syncStatus: "offline" });
        return get().needsBootstrap;
      }
    },

    bootstrapOwner: async (params) => {
      set({ loading: true });
      try {
        const payload = await apiRepository.bootstrapOwner(params);
        await acceptLogin(payload);
        toast({ message: `欢迎，${payload.user.username}！主理人账号已初始化`, tone: "success" });
        return payload;
      } finally {
        set({ loading: false, initialized: true });
      }
    },

    login: async (params) => {
      set({ loading: true });
      try {
        const payload = await apiRepository.loginWithPassword(params);
        await acceptLogin(payload);
        toast({ message: `欢迎回来，${payload.user.username}`, tone: "success" });
        return payload;
      } finally {
        set({ loading: false, initialized: true });
      }
    },

    loginByToken: async (accessToken) => {
      set({ loading: true });
      try {
        const payload = await apiRepository.loginWithToken(accessToken.trim());
        await acceptLogin(payload);
        toast({ message: `已通过访问令牌登录（${payload.user.username}）`, tone: "success" });
        return payload;
      } finally {
        set({ loading: false, initialized: true });
      }
    },

    logout: async () => {
      if (apiRepository.getSyncState().pendingCount) {
        toast("还有未同步的修改，请先联网同步再退出", "error");
        return false;
      }
      try {
        if (storage.getAuthToken() && !get().offlineSession) await apiRepository.logout();
      } catch {
        // Local sign-out remains possible when the server is unreachable.
      }
      const clearing = storage.clearCachedSnapshots();
      storage.clearAuthStorage();
      clearWorkspace();
      await clearing;
      toast("已退出登录");
      return true;
    },

    setServerOrigin: async (origin) => {
      const serverOrigin = normalizeServerOrigin(origin) || resolveDefaultServerOrigin();
      if (serverOrigin !== apiRepository.resolveServerOrigin()) {
        if (apiRepository.getSyncState().pendingCount || (await storage.getSyncQueue()).length) {
          throw new Error("还有未同步的修改，请先在当前服务器完成同步");
        }
        storage.clearAuthStorage();
        clearWorkspace();
      }
      storage.setServerOrigin(origin);
      set({ serverOrigin, needsBootstrap: false, lastSyncError: null });
      if (get().authenticated) await get().refreshSnapshot();
      else if (storage.getAuthToken()) await get().initApp();
      else await get().probeBootstrap();
      return serverOrigin;
    },

    refreshSnapshot: async (successMessage) => {
      const token = storage.getAuthToken();
      if (!token || !get().authenticated) return false;
      const origin = apiRepository.resolveServerOrigin();
      const current = () => storage.getAuthToken() === token && get().authenticated &&
        origin === apiRepository.resolveServerOrigin();
      const refresh = async () => {
        const started = generation;
        if (successMessage) set({ syncStatus: "syncing" });
        try {
          if (get().offlineSession) {
            const session = await apiRepository.resolveSession();
            if (!current() || started !== generation) return false;
            if (!session.authenticated || session.role !== "owner" || session.user?.role !== "owner" ||
                session.user.id !== get().user?.id) {
              invalidateSession();
              return false;
            }
            apiRepository.requireSessionCheck(false);
            set({ offlineSession: false });
          }
          await apiRepository.flushQueue();
          if (!current() || started !== generation) return false;
          const { pendingCount, lastError, status } = apiRepository.getSyncState();
          if (pendingCount || lastError) {
            set({
              syncStatus: status,
              lastSyncError: lastError || `仍有 ${pendingCount} 项变更未同步，请稍后重试`,
            });
            return false;
          }

          const sequence = apiRepository.getWriteSequence();
          const habitsAtRequest = usePlannerStore.getState().habits;
          const recipesAtRequest = useRecipeStore.getState().recipes;
          const eventsAtRequest = useKitchenStore.getState().events;
          const revision = get().revision;
          const payload = !successMessage && revision != null
            ? await apiRepository.fetchUpdates(revision)
            : await apiRepository.fetchSnapshot();
          if (!current() || started !== generation) return false;
          if (sequence !== apiRepository.getWriteSequence() || apiRepository.getSyncState().pendingCount ||
              eventsAtRequest !== useKitchenStore.getState().events) {
            // A completed local edit may have overtaken this older response.
            // Leave the cursor untouched so we retry on the next foreground tick.
            if (get().syncStatus === "syncing" && !apiRepository.getSyncState().pendingCount) {
              set({ syncStatus: "idle" });
            }
            return false;
          }
          if ("unchanged" in payload) {
            recordOnlineSync();
            set({ syncStatus: "synced", lastSyncError: null, lastSyncedAt: Date.now() });
            return true;
          }
          const habits = usePlannerStore.getState().habits;
          const { recipes, managedTags } = useRecipeStore.getState();
          if (recipes !== recipesAtRequest || habits !== habitsAtRequest) {
            // Older servers have no cursor. Preserve optimistic edits before
            // their queued writes are observable, then refetch on the next tick.
            if (recipes !== recipesAtRequest) {
              payload.recipes = recipes;
              payload.recipeTags = managedTags;
            }
            if (habits !== habitsAtRequest) payload.plannerHabits = habits;
            if (revision != null) payload.revision = revision;
            else delete payload.revision;
          }
          get().hydrateFromSnapshot(payload);
          return true;
        } catch (err) {
          if (!current() || started !== generation) return false;
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
            invalidateSession();
            return false;
          }
          const offline = isConnectionError(err);
          const message = offline ? connectionMessage(err) : err instanceof Error ? err.message : "同步失败，请稍后重试";
          set({ syncStatus: offline ? "offline" : "error", lastSyncError: message });
          return false;
        }
      };

      if (!refreshing || refreshing.token !== token) {
        const request = refresh().finally(() => {
          if (refreshing?.request === request) refreshing = null;
        });
        refreshing = { token, request };
      }
      const ok = await refreshing.request;
      if (successMessage && current()) {
        if (ok) toast(successMessage, "success");
        else if (get().pendingMutations && !apiRepository.getEditConflict()) {
          toast(`仍有 ${get().pendingMutations} 项变更未同步，请稍后重试`, "error");
        } else toast(get().lastSyncError || "有新的变更，请稍后再同步", "error");
      }
      return ok;
    },

    setDinerNickname: (name) => {
      storage.setInviteNickname(name);
      set({ dinerNickname: name.trim() });
    },

    changePassword: async (currentPassword, newPassword) => {
      try {
        const res = await apiRepository.changePassword({ currentPassword, newPassword });
        if (res.ok) {
          toast("密码已修改，请妥善保管新密码", "success");
          return { ok: true };
        }
        return { ok: false, message: "密码修改失败" };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : "密码修改失败" };
      }
    },

    refreshSecurityLists: async () => {
      if (!storage.getAuthToken()) return;
      try {
        const response = await apiRepository.listApiTokens();
        if (response.ok) set({ apiTokens: response.apiTokens });
      } catch {
        // ignore network errors
      }
    },

    createApiToken: async (name, expiresInDays) => {
      try {
        const res = await apiRepository.createApiToken({ name, expiresInDays });
        if (res.ok) {
          set({ apiTokens: res.apiTokens });
          return { ok: true, rawToken: res.rawToken };
        }
        return { ok: false, message: "创建令牌失败" };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : "创建令牌失败" };
      }
    },

    revokeApiToken: async (tokenId) => {
      try {
        const res = await apiRepository.revokeApiToken(tokenId);
        if (res.ok) {
          set({ apiTokens: res.apiTokens });
          toast("已吊销该访问令牌");
          return true;
        }
        return false;
      } catch (err) {
        toast(err instanceof Error ? err.message : "吊销失败", "error");
        return false;
      }
    },

    clearDemoData: async (scope = "all") => {
      try {
        const payload = await apiRepository.clearDemoData(scope);
        get().hydrateFromSnapshot(payload);
        usePlannerStore.getState().setUI({ sel: null, habitSel: null });
        const label =
          scope === "planner"
            ? "日程示例数据"
            : scope === "kitchen"
              ? "厨房示例数据"
              : "示例数据";
        toast(`已清空${label}，你自建的内容已保留`, "success");
        return true;
      } catch (err) {
        toast(err instanceof Error ? err.message : "清空示例数据失败", "error");
        return false;
      }
    },

    restoreDemoData: async (scope = "all") => {
      try {
        const payload = await apiRepository.restoreDemoData(scope);
        get().hydrateFromSnapshot(payload);
        const label =
          scope === "planner"
            ? "日程示例数据"
            : scope === "kitchen"
              ? "厨房示例数据"
              : "示例数据";
        toast(`已恢复${label}`, "success");
        return true;
      } catch (err) {
        toast(err instanceof Error ? err.message : "恢复示例数据失败", "error");
        return false;
      }
    },

    addFriendTaboo: async (rule) => {
      const clean = rule.trim();
      if (!clean) return false;
      const current = get().friendTaboos;
      if (current.includes(clean)) return false;
      const next = [...current, clean];
      set({ friendTaboos: next });
      useKitchenStore.getState().setFriendTaboos(next);
      if (storage.getAuthToken()) {
        await apiRepository.patchKitchenSettings({ friendTaboos: next });
      }
      return true;
    },

    removeFriendTaboo: async (rule) => {
      const next = get().friendTaboos.filter((r) => r !== rule);
      set({ friendTaboos: next });
      useKitchenStore.getState().setFriendTaboos(next);
      if (storage.getAuthToken()) {
        await apiRepository.patchKitchenSettings({ friendTaboos: next });
      }
    },

    clearPersonTaboos: async (person) => {
      const p = person.trim();
      if (!p) return;
      const next = get().friendTaboos.filter((rule) => {
        const m = rule.match(/^([^：::\s]{1,10})\s*[：:]/);
        const owner = m ? m[1].trim() : "好友";
        return owner !== p;
      });
      set({ friendTaboos: next });
      useKitchenStore.getState().setFriendTaboos(next);
      if (storage.getAuthToken()) {
        await apiRepository.patchKitchenSettings({ friendTaboos: next });
      }
    },
  };
});

const identitySelector = (state: AuthStoreState) => state;

const useAuthStoreHook = (<U = AuthStoreState>(
  selector?: (state: AuthStoreState) => U
): U => {
  const sel =
    selector ?? (identitySelector as unknown as (state: AuthStoreState) => U);
  return useSyncExternalStore(
    authStoreApi.subscribe,
    () => sel(authStoreApi.getState()),
    () => sel(authStoreApi.getState())
  );
}) as UseBoundClientStore<AuthStoreState>;

export const useAuthStore: UseBoundClientStore<AuthStoreState> = Object.assign(
  useAuthStoreHook,
  authStoreApi
);
