import { useSyncExternalStore } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiRepository, ApiError, type DemoDataScope } from "@/adapters/apiRepository";
import { applyThemeToDocument, storage } from "@/adapters/storage";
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
  inviteToken: string;
  friendTaboos: string[];
  dinerNickname: string;
  apiTokens: ApiTokenRecord[];
  users: AccountUser[];
  // Actions
  initApp: () => Promise<void>;
  probeBootstrap: () => Promise<boolean>;
  bootstrapOwner: (params: {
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
  refreshSnapshot: () => Promise<void>;
  setDinerNickname: (name: string) => void;
  hydrateFromSnapshot: (payload: SpaceSnapshotPayload) => void;
  // Security & Account Management
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; message?: string }>;
  refreshSecurityLists: () => Promise<void>;
  createApiToken: (name: string, expiresInDays?: number) => Promise<{ ok: boolean; rawToken?: string; message?: string }>;
  revokeApiToken: (tokenId: string) => Promise<boolean>;
  createUser: (username: string, password: string, role?: UserRole) => Promise<{ ok: boolean; message?: string }>;
  deleteUser: (userId: string) => Promise<boolean>;
  rotateInviteToken: () => Promise<string | null>;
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
  if (!listenersWired) {
    listenersWired = true;
    apiRepository.subscribeSyncState((snap) => {
      set({
        syncStatus: snap.status,
        pendingMutations: snap.pendingCount,
        lastSyncError: snap.lastError,
      });
    });
    apiRepository.setUnauthorizedHandler(() => {
      if (!get().authenticated) return;
      storage.clearAuthStorage();
      set({
        authenticated: false,
        user: null,
        role: "guest",
        authType: null,
      });
      toast({ message: "登录状态已失效，请重新登录", tone: "error" });
    });
  }

  return {
    authenticated: Boolean(storage.getAuthToken() && storage.getAuthUser()),
    needsBootstrap: false,
    initialized: false,
    loading: false,
    user: storage.getAuthUser(),
    role: storage.getAuthRole(),
    authType: storage.getAuthType(),
    serverOrigin: apiRepository.resolveServerOrigin(),
    syncStatus: "idle",
    pendingMutations: 0,
    lastSyncError: null,
    inviteToken: "",
    friendTaboos: [],
    dinerNickname: storage.getInviteNickname(),
    apiTokens: [],
    users: [],

    hydrateFromSnapshot: (payload) => {
      if (payload.token) {
        storage.setAuthToken(payload.token);
      }
      if (payload.user) {
        storage.setAuthUser(payload.user);
      }
      storage.setAuthRole(payload.role ?? "owner");
      storage.setAuthType(payload.authType ?? "session");

      hydrateAllDomainStores(payload);

      set({
        authenticated: true,
        needsBootstrap: false,
        user: payload.user,
        role: payload.role ?? "owner",
        authType: payload.authType ?? "session",
        inviteToken: payload.inviteToken ?? payload.kitchenSettings?.inviteToken ?? "",
        friendTaboos: payload.friendTaboos ?? payload.kitchenSettings?.friendTaboos ?? [],
        syncStatus: "synced",
        lastSyncError: null,
      });
    },

    initApp: async () => {
      applyThemeToDocument(storage.getTheme());
      set({ loading: true, serverOrigin: apiRepository.resolveServerOrigin() });

      // Warm cached snapshots from IndexedDB first for instant render & offline safety
      await Promise.all([
        usePlannerStore.getState().loadCached(),
        useKitchenStore.getState().loadCached(),
        apiRepository.hydrateQueueFromStorage(),
      ]);

      try {
        const session = await apiRepository.resolveSession();
        if (session.authenticated && session.user) {
          storage.setAuthUser(session.user);
          storage.setAuthRole(session.role);
          if (session.authType) storage.setAuthType(session.authType);
          set({
            authenticated: true,
            needsBootstrap: false,
            user: session.user,
            role: session.role,
            authType: session.authType ?? "session",
            inviteToken: session.inviteToken ?? "",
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
          // Network unreachable: keep local cached auth if present, otherwise stay unauthenticated
          const hasLocal = Boolean(storage.getAuthToken() && storage.getAuthUser());
          set({
            authenticated: hasLocal,
            syncStatus: hasLocal ? "offline" : "idle",
            lastSyncError: hasLocal ? "离线模式：使用本地缓存数据" : null,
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
      await storage.clearCachedSnapshots();
      await apiRepository.clearSyncQueue();
      usePlannerStore.getState().resetStore();
      useRecipeStore.getState().resetStore();
      useKitchenStore.getState().resetStore();
      useTimerStore.getState().resetStore();
      set({
        authenticated: false,
        user: null,
        role: "guest",
        authType: null,
        inviteToken: "",
        friendTaboos: [],
        apiTokens: [],
        users: [],
        syncStatus: "idle",
        pendingMutations: 0,
        lastSyncError: null,
      });
      toast("已退出登录");
    },

    setServerOrigin: async (origin) => {
      storage.setServerOrigin(origin);
      const serverOrigin = apiRepository.resolveServerOrigin();
      set({ serverOrigin });
      await get().probeBootstrap();
      return serverOrigin;
    },

    refreshSnapshot: async () => {
      set({ syncStatus: "syncing" });
      try {
        await apiRepository.flushQueue();
        const payload = await apiRepository.fetchSnapshot();
        get().hydrateFromSnapshot(payload);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          throw err;
        }
        set({
          syncStatus: "offline",
          lastSyncError: err instanceof Error ? err.message : "同步失败",
        });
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
        const [tokensRes, usersRes] = await Promise.all([
          apiRepository.listApiTokens().catch(() => null),
          get().role === "owner" ? apiRepository.listUsers().catch(() => null) : Promise.resolve(null),
        ]);
        set({
          ...(tokensRes?.ok ? { apiTokens: tokensRes.apiTokens } : {}),
          ...(usersRes?.ok ? { users: usersRes.users } : {}),
        });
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

    createUser: async (username, password, role = "member") => {
      try {
        const res = await apiRepository.createUser({ username, password, role });
        if (res.ok) {
          set({ users: res.users });
          toast(`已创建账号 ${username}`, "success");
          return { ok: true };
        }
        return { ok: false, message: "创建账号失败" };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : "创建账号失败" };
      }
    },

    deleteUser: async (userId) => {
      try {
        const res = await apiRepository.deleteUser(userId);
        if (res.ok) {
          set({ users: res.users });
          toast("已删除账号");
          return true;
        }
        return false;
      } catch (err) {
        toast(err instanceof Error ? err.message : "删除账号失败", "error");
        return false;
      }
    },

    rotateInviteToken: async () => {
      try {
        const res = await apiRepository.rotateInviteToken();
        if (res.ok && res.inviteToken) {
          set({ inviteToken: res.inviteToken });
          toast("邀约链接口令已重置，旧链接已失效", "success");
          return res.inviteToken;
        }
        return null;
      } catch (err) {
        toast(err instanceof Error ? err.message : "重置失败", "error");
        return null;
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
