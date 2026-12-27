import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRepository } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";
import { useAuthStore } from "@/stores/authStore";
import { useRecipeStore } from "@/stores/recipeStore";
import type { Recipe, SpaceSnapshotPayload } from "@/types/kitchen";

const recipe: Recipe = {
  id: "soup", title: "汤", ingredients: [], ingredientBowls: [], steps: [], tags: [], updatedAt: "v1",
};
const snapshot = {
  authenticated: true, role: "owner", user: { id: "1", username: "cook", role: "owner" },
  recipes: [recipe], revision: 10,
} as SpaceSnapshotPayload;

beforeEach(async () => {
  storage.resetMemoryStorageForTests();
  await apiRepository.clearSyncQueue();
  storage.setAuthToken("first");
  useAuthStore.getState().hydrateFromSnapshot(snapshot);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await apiRepository.clearSyncQueue();
});

describe("foreground synchronization", () => {
  it("coalesces foreground checks without hydrating an unchanged workspace", async () => {
    const check = vi.spyOn(apiRepository, "fetchUpdates").mockResolvedValue({ unchanged: true, revision: 10 });
    const existing = useRecipeStore.getState().recipes;
    const refresh = useAuthStore.getState().refreshSnapshot;
    expect(await Promise.all([refresh(), refresh()])).toEqual([true, true]);
    expect(check).toHaveBeenCalledExactlyOnceWith(10);
    expect(useRecipeStore.getState().recipes).toBe(existing);
    expect(useAuthStore.getState().lastSyncedAt).toBeGreaterThan(0);
    check.mockResolvedValueOnce({ ...snapshot, revision: 11, recipes: [{ ...recipe, title: "新菜" }] });
    await refresh();
    expect(useRecipeStore.getState().recipes[0].title).toBe("新菜");
    expect(useAuthStore.getState().revision).toBe(11);
  });

  it("does not apply a response overtaken by a completed edit or a new login", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true })));
    const check = vi.spyOn(apiRepository, "fetchUpdates").mockImplementationOnce(async () => {
      await useRecipeStore.getState().upsertRecipe({ ...recipe, title: "本机修改" });
      await apiRepository.flushQueue();
      return { ...snapshot, revision: 11 };
    });
    const refresh = useAuthStore.getState().refreshSnapshot;
    expect(await refresh()).toBe(false);
    expect(useRecipeStore.getState().recipes[0].title).toBe("本机修改");
    expect(useAuthStore.getState().revision).toBe(10);
    check.mockImplementationOnce(async () => {
      storage.setAuthToken("another");
      return { ...snapshot, revision: 12 };
    });
    expect(await refresh()).toBe(false);
    expect(useRecipeStore.getState().recipes[0].title).toBe("本机修改");
  });

  it("checks the acknowledged server version on the next save of a draft", async () => {
    const fetcher = vi.fn(async (_: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      return Response.json({ recipe: { ...recipe, updatedAt: body.title } });
    });
    vi.stubGlobal("fetch", fetcher);
    await apiRepository.upsertRecipe({ ...recipe, title: "v2" });
    await apiRepository.flushQueue();
    await apiRepository.upsertRecipe({ ...recipe, title: "v3" });
    await apiRepository.flushQueue();
    expect(fetcher.mock.calls.map(([, init]) => JSON.parse(String(init.body)).ifCurrent))
      .toEqual([{ updatedAt: "v1" }, { updatedAt: "v2" }]);
    expect(apiRepository.isOwnVersion(recipe.id, "v3")).toBe(true);
  });

  it("pauses on an offline conflict and requires an explicit choice before retrying", async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json({ code: "EDIT_CONFLICT", current: { ...recipe, updatedAt: "other" } }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ recipe: { ...recipe, updatedAt: "final" } }));
    vi.stubGlobal("fetch", fetcher);
    await apiRepository.upsertRecipe({ ...recipe, title: "草稿" });
    await apiRepository.flushQueue();
    expect(apiRepository.getSyncState().status).toBe("offline");
    await apiRepository.flushQueue();
    await apiRepository.flushQueue();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(apiRepository.getEditConflict()?.label).toBe("草稿");
    expect((await storage.getSyncQueue())[0].body).toMatchObject({ title: "草稿" });
    await apiRepository.resolveEditConflict(true);
    expect(JSON.parse(fetcher.mock.calls[2][1].body).ifCurrent).toEqual({ updatedAt: "other" });
    expect(apiRepository.getSyncState().pendingCount).toBe(0);
    expect(apiRepository.getEditConflict()).toBeNull();
  });

  it("preserves the first text precondition through offline typing and can discard the conflicting text only", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    for (const [title, before] of [["想", "原名"], ["想做", "想"]]) {
      await apiRepository.patchPlannerTask("task", { title }, undefined, { title: before });
      await apiRepository.flushQueue();
    }
    await apiRepository.patchPlannerTask("task", { pri: 1 });
    await apiRepository.flushQueue();
    const online = vi.fn().mockResolvedValueOnce(Response.json({
      code: "TASK_CHANGED", task: { title: "别人改名" },
    }, { status: 409 })).mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal("fetch", online);
    await apiRepository.flushQueue();
    expect(JSON.parse(online.mock.calls[0][1].body)).toEqual({ title: "想做", ifCurrent: { title: "原名" } });
    expect(apiRepository.getEditConflict()?.label).toBe("想做");
    await apiRepository.resolveEditConflict(false);
    expect(JSON.parse(online.mock.calls[1][1].body)).toEqual({ pri: 1 });
    expect(apiRepository.getSyncState().pendingCount).toBe(0);
  });
});
