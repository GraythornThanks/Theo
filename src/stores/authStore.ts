import { useSyncExternalStore } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiRepository, ApiError, type DemoDataScope } from "@/adapters/apiRepository";
import { applyThemeToDocument, storage, SYNC_STORAGE_KEYS } from "@/adapters/storage";
import type {
  AccountUser,
  ApiTokenRecord,
  AuthType,
  SyncStatus,
  UserRole,
} from "@/types/auth";
import type { SpaceSnapshotPayload } from "@/types/kitchen";
import { useKitchenStore } from "./kitchenStore";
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
  logout: () => Promise<void>;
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
  function clearWorkspace() {
    set({
      authenticated: false,
      user: null,
      role: "guest",
      authType: null,
      friendTaboos: [],
      apiTokens: [],
      syncStatus: "idle",
      pendingMutations: 0,
      lastSyncError: null,
    });
    usePlannerStore.getState().resetStore();
    useRecipeStore.getState().resetStore();
    useKitchenStore.getState().resetStore();
    useTimerStore.getState().resetStore();
  }

  if (!listenersWired) {
    listenersWired = true;
    apiRepository.subscribeSyncState((snap) => {
      set({
        syncStatus: snap.status,
        pendingMutations: snap.pendingCount,
        lastSyncError: snap.lastError,
      });
    });
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (event) => {
        if (event.key !== null && event.key !== SYNC_STORAGE_KEYS.AUTH_TOKEN) return;
        if (get().authenticated && !storage.getAuthToken()) clearWorkspace();
      });
    }
    apiRepository.setUnauthorizedHandler(() => {
      if (!get().authenticated) return;
      storage.clearAuthStorage();
      clearWorkspace();
      toast({ message: "登录状态已失效，请重新登录", tone: "error" });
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
    syncStatus: "idle",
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

      hydrateAllDomainStores(payload);

      set({
        authenticated: true,
        needsBootstrap: false,
        user: payload.user,
        role: payload.role,
        authType: payload.authType ?? "session",
        friendTaboos: payload.friendTaboos ?? payload.kitchenSettings?.friendTaboos ?? [],
        syncStatus: "synced",
        lastSyncError: null,
      });
    },

    initApp: async () => {
      applyThemeToDocument(storage.getTheme());
      set({ loading: true, serverOrigin: apiRepository.resolveServerOrigin() });

      try {
        const session = await apiRepository.resolveSession();
        if (session.authenticated && session.role === "owner" && session.user?.role === "owner" && storage.getAuthToken()) {
          await Promise.all([
            usePlannerStore.getState().loadCached(),
            useKitchenStore.getState().loadCached(),
            apiRepository.hydrateQueueFromStorage(),
          ]);
          storage.setAuthUser(session.user);
          storage.setAuthRole(session.role);
          if (session.authType) storage.setAuthType(session.authType);
          set({
            authenticated: true,
            needsBootstrap: false,
            user: session.user,
            role: session.role,
            authType: session.authType ?? "session",
            friendTaboos: session.friendTaboos ?? [],
          });
          await get().refreshSnapshot();
        } else {
          storage.clearAuthStorage();
          set({
            authenticated: false,
            needsBootstrap: Boolean(session.needsBootstrap),
            user: null,
            role: "guest",
            authType: null,
          });
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          storage.clearAuthStorage();
          set({
            authenticated: false,
            user: null,
            role: "guest",
            authType: null,
          });
        } else {
          set({
            authenticated: false,
            user: null,
            role: "guest",
            authType: null,
            syncStatus: "offline",
            lastSyncError: "无法验证登录状态，请联网后重试",
          });
        }
      } finally {
        set({ initialized: true, loading: false });
      }
    },

    probeBootstrap: async () => {
      try {
        const res = await apiRepository.checkBootstrap();
        const needs = Boolean(res.needsBootstrap);
        set({ needsBootstrap: needs });
        return needs;
      } catch {
        return get().needsBootstrap;
      }
    },

    bootstrapOwner: async (params) => {
      set({ loading: true });
      try {
        const payload = await apiRepository.bootstrapOwner(params);
        get().hydrateFromSnapshot(payload);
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
        get().hydrateFromSnapshot(payload);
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
        get().hydrateFromSnapshot(payload);
        toast({ message: `已通过访问令牌登录（${payload.user.username}）`, tone: "success" });
        return payload;
      } finally {
        set({ loading: false, initialized: true });
      }
    },

    logout: async () => {
      try {
        if (storage.getAuthToken()) {
          await apiRepository.logout();
        }
      } catch {
        // Ignore network errors during logout
      }
      storage.clearAuthStorage();
      clearWorkspace();
      await storage.clearCachedSnapshots();
      await apiRepository.clearSyncQueue();
      toast("已退出登录");
    },

    setServerOrigin: async (origin) => {
      storage.setServerOrigin(origin);
      const serverOrigin = apiRepository.resolveServerOrigin();
      set({ serverOrigin });
      await get().probeBootstrap();
      return serverOrigin;
    },

    refreshSnapshot: async (successMessage) => {
      const token = storage.getAuthToken();
      if (!token || !get().authenticated) return false;
      const pending = () => {
        const state = apiRepository.getSyncState();
        if (!state.pendingCount && !state.lastError) return false;
        const message = state.pendingCount
          ? `仍有 ${state.pendingCount} 项变更未同步，请稍后重试`
          : state.lastError || "有变更未能同步";
        set({ syncStatus: state.status, lastSyncError: state.lastError || message });
        if (successMessage) toast(message, "error");
        return true;
      };
      set({ syncStatus: "syncing" });
      try {
        await apiRepository.flushQueue();
        if (pending()) return false;
        const habitsAtRequest = usePlannerStore.getState().habits;
        const recipesAtRequest = useRecipeStore.getState().recipes;
        const payload = await apiRepository.fetchSnapshot();
        if (token !== storage.getAuthToken() || !get().authenticated || pending()) return false;
        // A check-in or quick entry may finish while an older snapshot is in flight.
        const habits = usePlannerStore.getState().habits;
        const { recipes, managedTags } = useRecipeStore.getState();
        if (recipes !== recipesAtRequest) {
          payload.recipes = recipes;
          payload.recipeTags = managedTags;
        }
        get().hydrateFromSnapshot(habits === habitsAtRequest ? payload : { ...payload, plannerHabits: habits });
        if (successMessage) toast(successMessage, "success");
        return true;
      } catch (err) {
        if (token !== storage.getAuthToken() || !get().authenticated) return false;
        const message = err instanceof ApiError ? err.message : "无法连接服务器，请检查网络后重试";
        set({ syncStatus: err instanceof ApiError ? "error" : "offline", lastSyncError: message });
        if (successMessage) toast(message, "error");
        return false;
      }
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
