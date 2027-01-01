import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRepository } from "@/adapters/apiRepository";
import { normalizeServerOrigin, storage } from "@/adapters/storage";
import { AppRoutes } from "@/App";
import { recipeForm } from "@/core/kitchen/recipeForm";
import { useAuthStore } from "@/stores/authStore";
import { useKitchenStore } from "@/stores/kitchenStore";
import { usePlannerStore } from "@/stores/plannerStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { useToastStore } from "@/stores/toastStore";

const originalFetch = globalThis.fetch;

beforeEach(async () => {
  storage.resetMemoryStorageForTests();
  await apiRepository.clearSyncQueue();
  apiRepository.setUnauthorizedHandler(null);
  usePlannerStore.getState().resetStore();
  useRecipeStore.getState().resetStore();
  useKitchenStore.getState().resetStore();
  useToastStore.getState().clear();
  useAuthStore.setState({
    authenticated: false,
    needsBootstrap: false,
    initialized: true,
    loading: false,
    user: null,
    role: "guest",
    authType: null,
    serverOrigin: "",
    syncStatus: "idle",
    pendingMutations: 0,
    lastSyncError: null,
  });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Phase 2 storage adapter", () => {
  it("persists sync keys and normalizes server origin", () => {
    expect(normalizeServerOrigin("https://theo.home:8443/api///")).toBe(
      "https://theo.home:8443"
    );
    expect(storage.setServerOrigin("http://192.168.1.20:3001/api")).toBe(
      "http://192.168.1.20:3001"
    );
    expect(storage.getServerOrigin()).toBe("http://192.168.1.20:3001");

    storage.setAuthToken("ths_demo_token");
    storage.setAuthUser({ id: "usr_1", username: "owner", role: "owner" });
    storage.setAuthRole("owner");
    storage.setAuthType("session");

    expect(storage.getAuthToken()).toBe("ths_demo_token");
    expect(storage.getAuthUser()?.username).toBe("owner");
    expect(storage.getAuthRole()).toBe("owner");
    expect(storage.getAuthType()).toBe("session");

    storage.clearAuthStorage();
    expect(storage.getAuthToken()).toBe("");
    expect(storage.getAuthUser()).toBeNull();
    expect(storage.getAuthRole()).toBe("guest");

    const prefs = storage.setUiPrefs({
      mobileFace: "kitchen",
      lastKitchenPath: "/events",
    });
    expect(prefs.mobileFace).toBe("kitchen");
    expect(prefs.lastKitchenPath).toBe("/events");
    expect(storage.getUiPrefs().lastPlannerPath).toBe("/tasks");
  });

  it("keeps unfinished recipes separate by server, user and recipe, including the current new draft", async () => {
    const owner = { id: "alice", username: "alice", role: "owner" } as const;
    storage.setAuthUser(owner);
    const drafts = storage.recipeEdits("https://kitchen.test");
    const edit = { id: "soup", form: { ...recipeForm(), rawMemo: "待整理" }, base: null };
    await drafts.save(edit, true);
    await drafts.save({ ...edit, id: "other" }, false);
    expect(await drafts.read()).toEqual(edit);
    expect(await drafts.read("soup")).toEqual(edit);
    expect(await storage.recipeEdits("https://other.test").read("soup")).toBeNull();
    storage.setAuthUser({ ...owner, id: "bob" });
    expect(await storage.recipeEdits("https://kitchen.test").read()).toBeNull();
    expect(await storage.recipeEdits("https://kitchen.test").read("soup")).toBeNull();
    storage.setAuthUser(owner);
    await drafts.remove("other");
    expect(await drafts.read()).toEqual(edit);
    await drafts.remove(edit.id);
    expect(await drafts.read()).toBeNull();
    expect(await drafts.read("soup")).toBeNull();
  });

  it("persists async snapshot and sync queue via fallback store", async () => {
    await storage.setPlannerSnapshot({
      initialized: true,
      lists: [
        { id: "l1", name: "工作", emoji: "💼", pastel: "ice", sections: [] },
      ],
      tasks: [],
      habits: [],
      cachedAt: "2026-12-16T00:00:00.000Z",
    });
    const loaded = await storage.getPlannerSnapshot();
    expect(loaded?.initialized).toBe(true);
    expect(loaded?.lists).toHaveLength(1);

    await storage.clearCachedSnapshots();
    expect(await storage.getPlannerSnapshot()).toBeNull();
  });
});

describe("Phase 2 apiRepository", () => {
  it("keeps the workspace closed when saved credentials cannot be verified", async () => {
    storage.setAuthToken("old-session");
    storage.setAuthUser({ id: "usr_1", username: "owner", role: "owner" });
    storage.setAuthRole("owner");
    vi.spyOn(apiRepository, "resolveSession").mockRejectedValue(new TypeError("offline"));
    const planner = vi.spyOn(storage, "getPlannerSnapshot");
    const kitchen = vi.spyOn(storage, "getKitchenSnapshot");
    await useAuthStore.getState().initApp();
    expect(useAuthStore.getState().authenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(planner).not.toHaveBeenCalled();
    expect(kitchen).not.toHaveBeenCalled();
  });

  it("restores the configured login address after clearing a custom server", async () => {
    vi.stubEnv("VITE_DEFAULT_SERVER_ORIGIN", "https://theo.home:8443/api/");
    vi.spyOn(apiRepository, "checkBootstrap").mockResolvedValue({ ok: true, needsBootstrap: false });
    const { setServerOrigin } = useAuthStore.getState();
    await setServerOrigin("https://custom.example.com");
    expect(useAuthStore.getState().serverOrigin).toBe("https://custom.example.com");

    expect(await setServerOrigin("")).toBe("https://theo.home:8443");
    expect(storage.getServerOrigin()).toBe("");
    expect(useAuthStore.getState().serverOrigin).toBe("https://theo.home:8443");
    expect(apiRepository.resolveApiBaseUrl()).toBe("https://theo.home:8443/api");
  });

  it("resolves dynamic server origin and media URLs with zero hardcoded hosts", () => {
    expect(apiRepository.resolveServerOrigin()).toBe("");
    expect(apiRepository.resolveApiBaseUrl()).toBe("/api");
    expect(apiRepository.resolveMediaUrl("/api/media/abc.jpg")).toBe(
      "/api/media/abc.jpg"
    );

    storage.setServerOrigin("https://kitchen.example.com/");
    expect(apiRepository.resolveApiBaseUrl()).toBe(
      "https://kitchen.example.com/api"
    );
    expect(apiRepository.resolveMediaUrl("/api/media/abc.jpg")).toBe(
      "https://kitchen.example.com/api/media/abc.jpg"
    );
  });

  it("coalesces duplicate mutation keys while offline and flushes cleanly when back online", async () => {
    storage.setAuthToken("ths_valid_token");

    // First attempt fails with network error → items stay queued and coalesce by key
    const failFetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    globalThis.fetch = failFetch as unknown as typeof fetch;

    await apiRepository.enqueueMutation({
      key: "planner:task:t1",
      method: "PUT",
      path: "/planner/tasks/t1",
      body: { id: "t1", title: "旧标题" },
    });
    await apiRepository.flushQueue();

    expect(apiRepository.getSyncState().status).toBe("offline");
    expect(apiRepository.getSyncState().pendingCount).toBe(1);

    // Enqueue same key again with updated payload → coalesces in place
    await apiRepository.enqueueMutation({
      key: "planner:task:t1",
      method: "PUT",
      path: "/planner/tasks/t1",
      body: { id: "t1", title: "新标题" },
    });
    await apiRepository.flushQueue();

    const persisted = await storage.getSyncQueue();
    expect(persisted).toHaveLength(1);
    expect((persisted[0].body as { title: string }).title).toBe("新标题");

    // Network recovers → single coalesced PUT succeeds and queue drains
    const okFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    globalThis.fetch = okFetch as unknown as typeof fetch;

    await apiRepository.flushQueue();
    expect(okFetch).toHaveBeenCalledTimes(1);
    const sentBody = JSON.parse(String(okFetch.mock.calls[0][1]?.body));
    expect(sentBody.title).toBe("新标题");
    expect(apiRepository.getSyncState().status).toBe("synced");
    expect(apiRepository.getSyncState().pendingCount).toBe(0);
  });

  it("triggers unauthorized callback on HTTP 401", async () => {
    storage.setAuthToken("ths_expired");
    const onUnauth = vi.fn();
    apiRepository.setUnauthorizedHandler(onUnauth);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: false, message: "token expired" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      })
    ) as unknown as typeof fetch;

    await expect(apiRepository.fetchSnapshot()).rejects.toThrow("token expired");
    expect(onUnauth).toHaveBeenCalledTimes(1);
  });
});

describe("Phase 2 plannerStore", () => {
  it("hydrates snapshot, parses quick-add syntax, and supports 5s undoLast()", () => {
    const store = usePlannerStore.getState();
    store.hydrateFromSnapshot({
      plannerInitialized: true,
      plannerLists: [
        { id: "work", name: "工作", emoji: "💼", pastel: "ice", sections: [] },
      ],
      plannerTasks: [],
      plannerHabits: [],
    });

    expect(usePlannerStore.getState().lists).toHaveLength(1);

    const created = usePlannerStore
      .getState()
      .addTaskFromQuick("明天 晚上8点 !高 #聚餐 采购食材");
    expect(created).not.toBeNull();
    expect(created?.title).toBe("采购食材");
    expect(created?.time).toBe("20:00");
    expect(created?.pri).toBe(3);
    expect(created?.tags).toContain("聚餐");
    expect(usePlannerStore.getState().tasks).toHaveLength(1);

    // Delete triggers undoable toast (5000ms) and undoLast restores the task
    usePlannerStore.getState().deleteTask(created!.id);
    expect(usePlannerStore.getState().tasks).toHaveLength(0);
    const activeToast = useToastStore.getState().toasts[0];
    expect(activeToast?.durationMs).toBe(5000);
    expect(typeof activeToast?.onUndo).toBe("function");

    const restored = usePlannerStore.getState().undoLast();
    expect(restored).toBe(true);
    expect(usePlannerStore.getState().tasks).toHaveLength(1);
    expect(usePlannerStore.getState().tasks[0].title).toBe("采购食材");
  });
});

describe("Phase 2 route guards and public routes", () => {
  it("renders public /invite without authentication", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/invite"] },
        React.createElement(AppRoutes)
      )
    );
    // Public route is not blocked by RequireAuth (which would return empty string)
    expect(html.length).toBeGreaterThan(0);
    expect(html).not.toContain("主导航");
  });

  it.each([
    "/tasks", "/calendar", "/habits", "/matrix", "/recipes", "/recipes/abc/cook",
    "/events", "/events/match", "/kitchen", "/settings", "/manage", "/invite/private",
  ])("blocks protected %s when unauthenticated", (path) => {
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: [path] },
        React.createElement(AppRoutes)
      )
    );
    // RequireAuth renders <Navigate to="/login" />, so no protected workspace content leaks
    expect(html).toBe("");
  });

  it("renders sign-in form with autofill attributes and switches to bootstrap wizard when needsBootstrap is true", () => {
    const loginHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/login"] },
        React.createElement(AppRoutes)
      )
    ).toLowerCase();
    expect(loginHtml).toContain('autocomplete="username"');
    expect(loginHtml).toContain('autocomplete="current-password"');
    expect(loginHtml).toContain('spellcheck="false"');
    expect(loginHtml).toContain(">theo</span>");
    expect(loginHtml).not.toContain("日程与私房厨房");
    expect(loginHtml).not.toContain("登录你的个人空间");

    useAuthStore.setState({ needsBootstrap: true });
    const bootHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/login"] },
        React.createElement(AppRoutes)
      )
    ).toLowerCase();
    expect(bootHtml).toContain("初始化密钥");
    expect(bootHtml).toContain("创建账号并进入");
    expect(bootHtml).not.toContain("主理人");
    expect(bootHtml).toContain('autocomplete="new-password"');
  });

  it("renders protected /settings shell when authenticated", () => {
    useAuthStore.setState({
      authenticated: true,
      initialized: true,
      user: { id: "usr_1", username: "owner", role: "owner" },
      role: "owner",
      authType: "session",
    });
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/settings"] },
        React.createElement(AppRoutes)
      )
    );
    expect(html).toContain("设置");
    expect(html).toContain("账号与云端同步");
    expect(html).not.toContain("主理人");
    expect(html).not.toContain("系统账号管理");
    expect(html).not.toContain("重置口令");
    expect(html).toContain("在聚餐中分享或撤销本场链接");
  });
});
