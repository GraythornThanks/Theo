import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRepository } from "@/adapters/apiRepository";
import { deviceUnlock, eligibleOfflineAccess } from "@/adapters/offlineAccess";
import { storage } from "@/adapters/storage";
import { emptyNote } from "@/core/notes";
import { todayISO } from "@/lib/dates";
import { useAuthStore } from "@/stores/authStore";
import { useNoteStore } from "@/stores/noteStore";
import { usePlannerStore } from "@/stores/plannerStore";
import { useRecipeStore } from "@/stores/recipeStore";
import type { SpaceSnapshotPayload } from "@/types/kitchen";

const auth = useAuthStore.getState;
const owner = { id: "cook", role: "owner", username: "测试" } as const;
const session = { ok: true, authenticated: true, user: owner, role: "owner", authType: "session" };
const snapshot = {
  ...session, revision: 12, token: "saved", notes: [],
  recipes: [{ id: "r", title: "汤", ingredients: [], tags: [], steps: [{ stepNo: 1, text: "煮" }], updatedAt: "v1" }],
  plannerInitialized: true, plannerTasks: [], plannerLists: [],
  plannerHabits: [{ id: "water", name: "喝水", target: 8, log: {} }],
} as unknown as SpaceSnapshotPayload;

function seed() {
  auth().hydrateFromSnapshot({ ...snapshot, expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() });
}

beforeEach(async () => {
  storage.resetMemoryStorageForTests();
  await apiRepository.clearSyncQueue();
  vi.spyOn(deviceUnlock, "available").mockReturnValue(true);
  vi.spyOn(deviceUnlock, "disconnected").mockResolvedValue(false);
  vi.spyOn(deviceUnlock, "verify").mockResolvedValue(true);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  seed();
});

afterEach(() => {
  apiRepository.detachSyncQueue();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  storage.resetMemoryStorageForTests();
});

describe("offline owner access", () => {
  it("never opens a cache before the device challenge succeeds, even on a gateway error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>Bad gateway</html>", { status: 502 })));
    const read = vi.spyOn(storage, "getKitchenSnapshot");
    await auth().initApp();
    expect(auth().lastSyncError).toContain("502");
    expect(auth().offlineAvailableAt).toBeTruthy();
    expect(auth().authenticated).toBe(false);
    vi.mocked(deviceUnlock.verify).mockResolvedValueOnce(false);
    await expect(auth().unlockOffline()).rejects.toThrow("系统验证");
    expect(read).not.toHaveBeenCalled();
    expect(useRecipeStore.getState().recipes).toHaveLength(0);
    await auth().unlockOffline();
    expect(auth().offlineSession).toBe(true);
    expect(read).toHaveBeenCalledOnce();
    expect(useRecipeStore.getState().getById("r")?.steps).toHaveLength(1);
    expect(apiRepository.recipeVersion("r")).toBe("v1");
  });

  it("does not admit a browser, a guest, a different server, expired access or disabled offline access", () => {
    const grant = storage.getOfflineAccess()!;
    expect(eligibleOfflineAccess()).toBeTruthy();
    vi.mocked(deviceUnlock.available).mockReturnValueOnce(false);
    expect(eligibleOfflineAccess()).toBeNull();
    storage.setAuthRole("guest");
    expect(eligibleOfflineAccess()).toBeNull();
    storage.setAuthRole("owner");
    storage.setOfflineEnabled(false);
    expect(eligibleOfflineAccess()).toBeNull();
    storage.setOfflineEnabled(true);
    storage.setServerOrigin("https://another.test");
    expect(eligibleOfflineAccess()).toBeNull();
    storage.setServerOrigin("");
    storage.setOfflineAccess({ ...grant, expiresAt: Date.now() });
    expect(eligibleOfflineAccess()).toBeNull();
    storage.setOfflineAccess({ ...grant, verifiedAt: Date.now() - 7 * 86400000 });
    expect(eligibleOfflineAccess()).toBeNull();
    storage.setOfflineAccess(grant);
    storage.setAuthToken("replacement");
    expect(eligibleOfflineAccess()).toBeNull();
  });

  it("keeps notes, tasks and habit actions through another cold start and verifies identity before sending", async () => {
    await auth().initApp();
    await auth().unlockOffline();
    useNoteStore.getState().save({ ...emptyNote(), text: "菜谱灵感" });
    usePlannerStore.getState().createTask({ title: "买花椒" });
    usePlannerStore.getState().toggleHabitCheck("water", todayISO());
    await vi.waitFor(() => expect(auth().pendingMutations).toBe(3));
    await apiRepository.flushQueue();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await auth().logout()).toBe(false);
    await expect(auth().setServerOrigin("https://other.test")).rejects.toThrow("未同步");
    await auth().initApp();
    await auth().unlockOffline();
    expect(useNoteStore.getState().notes[0].text).toBe("菜谱灵感");
    expect(usePlannerStore.getState().tasks[0].title).toBe("买花椒");
    expect(usePlannerStore.getState().habits[0].log[todayISO()]).toBe(1);
    const send = vi.fn(async (url: string, init: RequestInit) => Response.json(
      url.endsWith("/session") ? session : init.method === "GET" ? { ...snapshot, revision: 13 } : { ok: true },
    ));
    vi.stubGlobal("fetch", send);
    expect(await auth().refreshSnapshot()).toBe(true);
    expect(send.mock.calls.map(([, opt]) => opt.method)).toEqual(["GET", "PUT", "PUT", "PATCH", "GET"]);
    expect(send.mock.calls[0][0]).toMatch(/auth\/session$/);
    expect(auth().offlineSession).toBe(false);
    expect(auth().pendingMutations).toBe(0);
    expect(await storage.getSyncQueue()).toEqual([]);
  });

  it.each([401, 403, 200])("denies offline access after an explicit rejection (%s)", async status => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ authenticated: false, role: "guest" }, { status })));
    await auth().initApp();
    expect(auth().authenticated).toBe(false);
    expect(storage.getAuthToken()).toBe("");
    expect(storage.getOfflineAccess()).toBeNull();
    await expect(auth().unlockOffline()).rejects.toThrow("离线解锁不可用");
    expect(deviceUnlock.verify).not.toHaveBeenCalled();
  });

  it("preserves a rejected session's writes only for the same owner after login", async () => {
    await auth().initApp();
    await auth().unlockOffline();
    useNoteStore.getState().save({ ...emptyNote(), text: "待传" });
    await vi.waitFor(() => expect(auth().pendingMutations).toBe(1));
    const server = vi.fn()
      .mockResolvedValueOnce(Response.json({ ...session, user: { ...owner, id: "other" } }))
      .mockResolvedValueOnce(Response.json({ ...snapshot, token: "new" }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json({ ...snapshot, token: undefined, revision: 13 }));
    vi.stubGlobal("fetch", server);
    expect(await auth().refreshSnapshot()).toBe(false);
    expect(auth().authenticated).toBe(false);
    expect(server).toHaveBeenCalledOnce();
    expect(await storage.getSyncQueue()).toEqual([]);
    expect(await storage.getNotes()).toBeNull();
    await auth().login({ username: "测试", password: "sample" });
    expect(server.mock.calls[2][0]).toMatch(/\/notes\//);
    expect(JSON.parse(server.mock.calls[2][1].body).text).toBe("待传");
    expect(server.mock.calls[2][1].headers.Authorization).toBe("Bearer new");
    expect(auth().pendingMutations).toBe(0);
  });

  it("rejects missing caches or a credential change during the native challenge", async () => {
    await auth().initApp();
    vi.mocked(deviceUnlock.verify).mockImplementationOnce(async () => {
      storage.setAuthToken("new");
      return true;
    });
    await expect(auth().unlockOffline()).rejects.toThrow("登录状态");
    expect(auth().authenticated).toBe(false);
    seed();
    await auth().initApp();
    await storage.clearCachedSnapshots();
    await expect(auth().unlockOffline()).rejects.toThrow("不完整");
    expect(auth().authenticated).toBe(false);
  });

  it("clears local access and workspace on logout, even while offline", async () => {
    await auth().initApp();
    await auth().unlockOffline();
    expect(await auth().logout()).toBe(true);
    expect(eligibleOfflineAccess()).toBeNull();
    storage.setAuthUser(owner);
    expect(await storage.getKitchenSnapshot()).toBeNull();
    expect(await storage.getPlannerSnapshot()).toBeNull();
  });

  it("distinguishes offline, HTTP server failures and a wrong password", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    await expect(apiRepository.resolveSession()).rejects.toThrow("设备未联网");
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response("gateway", { status: 503 }))
      .mockResolvedValueOnce(Response.json({ message: "账号或密码不正确" }, { status: 401 })));
    await expect(apiRepository.resolveSession()).rejects.toThrow("服务器暂时不可用（503）");
    await expect(apiRepository.loginWithPassword({ username: "user", password: "sample" }))
      .rejects.toThrow("账号或密码不正确");
  });

  it("shows the remote schedule before reapplying a date change against its latest value", async () => {
    const server = vi.fn()
      .mockResolvedValueOnce(Response.json({
        code: "TASK_CHANGED", task: { id: "t", title: "买菜", date: "2026-12-25" },
      }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal("fetch", server);
    await apiRepository.patchPlannerTask("t", { date: "2026-12-26" }, undefined, { date: "2026-12-24" });
    await apiRepository.flushQueue();
    expect(apiRepository.getEditConflict()).toMatchObject({
      label: "买菜", localTask: { date: "2026-12-26" }, current: { date: "2026-12-25" },
    });
    await apiRepository.resolveEditConflict(true);
    expect(JSON.parse(server.mock.calls[1][1].body)).toEqual({
      date: "2026-12-26", ifCurrent: { date: "2026-12-25" },
    });
  });

  it("requires a choice after remote task deletion, then restores the full local task", async () => {
    const server = vi.fn()
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json({ message: "未找到该任务" }, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal("fetch", server);
    const planner = usePlannerStore.getState();
    const task = planner.createTask({ title: "买菜", notes: "采购清单" });
    await apiRepository.flushQueue();
    planner.updateTask(task.id, { title: "逛超市" });
    await apiRepository.flushQueue();
    expect(apiRepository.getEditConflict()?.restoreTaskId).toBe(task.id);
    await apiRepository.resolveEditConflict(true, planner.taskOf(task.id)!);
    expect(server.mock.calls[2][1].method).toBe("PUT");
    expect(JSON.parse(server.mock.calls[2][1].body)).toMatchObject({ title: "逛超市", notes: "采购清单" });
  });

  it("keeps the local count only after checking the new remote count", async () => {
    const day = todayISO();
    const server = vi.fn()
      .mockResolvedValueOnce(Response.json({
        code: "HABIT_CHANGED", habit: { id: "water", name: "喝水", log: { [day]: 4 } },
      }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal("fetch", server);
    await apiRepository.patchPlannerHabit("water", { action: "set", day, count: 7, expectedCount: 3, operationId: "one" });
    await apiRepository.flushQueue();
    await apiRepository.resolveEditConflict(true);
    expect(JSON.parse(server.mock.calls[1][1].body)).toMatchObject({ count: 7, expectedCount: 4, operationId: "one" });
  });
});
