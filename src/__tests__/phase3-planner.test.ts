import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRepository } from "@/adapters/apiRepository";
import * as device from "@/adapters/device";
import { storage } from "@/adapters/storage";
import { AppRoutes } from "@/App";
import { HabitEmojiPicker, habitEmojiSuggestions } from "@/components/planner/HabitEmojiPicker";
import { addDaysISO, calendarMonthDate, parseISO, parseQuick, taskDatePresets, todayISO, whenLabel } from "@/lib/dates";
import { habitColorStyle, isHexColor } from "@/lib/habitColor";
import * as media from "@/lib/useMediaQuery";
import { useAuthStore } from "@/stores/authStore";
import { countOpenToday, countScheduledTodos, defaultCalendarEntryMode, usePlannerStore } from "@/stores/plannerStore";
import { useToastStore } from "@/stores/toastStore";
import type { Habit, Task, TaskList } from "@/types/planner";

const originalFetch = globalThis.fetch;

function renderTasks(path = "/tasks") {
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [path] },
      React.createElement(AppRoutes)
    )
  );
}

function seedHydratedPlanner() {
  const td = todayISO();
  const lists: TaskList[] = [
    {
      id: "proj",
      name: "项目跟踪",
      emoji: "📌",
      pastel: "lavender",
      sections: ["产品", "设计", "开发"],
    },
  ];
  const tasks: Task[] = [
    {
      id: "t-today",
      kind: "todo",
      title: "接口联调评审",
      list: "proj",
      section: "开发",
      date: td,
      endDate: null,
      time: "14:00",
      dur: 60,
      pri: 3,
      tags: ["发布"],
      notes: "",
      items: [],
      done: false,
      doneAt: null,
      created: td,
      order: 1,
    },
    {
      id: "t-multi",
      kind: "todo",
      title: "UI 设计",
      list: "proj",
      section: "设计",
      date: td,
      endDate: addDaysISO(td, 2),
      time: null,
      dur: 60,
      pri: 2,
      tags: [],
      notes: "",
      items: [],
      done: false,
      doneAt: null,
      created: td,
      order: 2,
    },
    {
      id: "t-late",
      kind: "todo",
      title: "过期未处理事项",
      list: "inbox",
      section: null,
      date: addDaysISO(td, -2),
      endDate: null,
      time: null,
      dur: 60,
      pri: 1,
      tags: [],
      notes: "",
      items: [],
      done: false,
      doneAt: null,
      created: addDaysISO(td, -3),
      order: 3,
    },
  ];
  const habits: Habit[] = [
    {
      id: "h-sleep",
      name: "早睡",
      emoji: "🌙",
      pastel: "lavender",
      target: 1,
      unit: "",
      note: "23:30 前上床",
      log: { [td]: 1 },
    },
    {
      id: "h-water",
      name: "喝水",
      emoji: "💧",
      pastel: "ice",
      target: 8,
      unit: "杯",
      note: "一杯 250ml",
      log: { [td]: 3 },
    },
  ];

  usePlannerStore.getState().hydrateFromSnapshot({
    plannerInitialized: true,
    plannerLists: lists,
    plannerTasks: tasks,
    plannerHabits: habits,
  });

  return { td, lists, tasks, habits };
}

beforeEach(async () => {
  storage.resetMemoryStorageForTests();
  await apiRepository.clearSyncQueue();
  usePlannerStore.getState().resetStore();
  useToastStore.getState().clear();
  useAuthStore.setState({
    authenticated: true,
    needsBootstrap: false,
    initialized: true,
    loading: false,
    user: { id: "usr_owner", username: "owner", role: "owner" },
    role: "owner",
    authType: "session",
    serverOrigin: "",
    syncStatus: "synced",
    pendingMutations: 0,
    lastSyncError: null,
  });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("Habit emoji candidates", () => {
  it.each([
    ["每天喝水", "💧"], ["早睡", "🌙"], ["早起", "☀️"], ["跑步", "🏃"],
    ["吃早餐", "🍳"], ["锻炼", "🏋️"], ["workbuddy打卡", "💼"], ["阅读", "📚"],
  ])("prioritizes a matching emoji for %s without duplicating defaults", (name, emoji) => {
    const icons = habitEmojiSuggestions(name, "✨").map(([icon]) => icon);
    expect(icons[0]).toBe(emoji);
    expect(icons).toHaveLength(5);
    expect(new Set(icons).size).toBe(5);
  });

  it("keeps the chosen emoji available after renaming, without selecting over a custom icon", () => {
    const render = (value: string) => renderToStaticMarkup(React.createElement(HabitEmojiPicker, {
      name: "晨跑", value, onChange: () => {},
    }));
    expect(render("🏋️")).toContain('aria-label="力量训练 🏋️" aria-pressed="true"');
    expect(render("🐳")).not.toContain('aria-pressed="true"');
    expect(render("🐳")).toContain('aria-label="更多表情"');
  });
});

describe("Habit card colors", () => {
  it("keeps presets theme-aware and picks a legible foreground for custom colors", () => {
    expect(habitColorStyle("ice")).toEqual({
      backgroundColor: "var(--pastel-ice)", borderColor: "var(--pastel-ice-edge)",
    });
    expect(habitColorStyle("#102030")).toMatchObject({ backgroundColor: "#102030", color: "#fff" });
    expect(habitColorStyle("#ffBB77")).toMatchObject({ backgroundColor: "#ffBB77", color: "#000" });
    expect(habitColorStyle("#xyz")).toEqual(habitColorStyle("mint"));
    expect(isHexColor("#11223344")).toBe(false);
  });

  it("displays the custom color after a cached reload and can switch back to a preset", async () => {
    seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const water = store.habitOf("h-water")!;
    expect(store.updateHabit(water, { ...water, pastel: "#102030" })).toBe(true);
    store.resetStore();
    await store.loadCached();
    expect(renderTasks("/habits")).toContain("background-color:#102030");
    const edited = store.habitOf(water.id)!;
    expect(store.updateHabit(edited, { ...edited, pastel: "ice" })).toBe(true);
    expect(renderTasks("/habits")).toContain("background-color:var(--pastel-ice)");
  });
});

describe("Phase 3 cloud-synced plannerStore mutations & undo", () => {
  it("keeps the selected day across months and clamps to leap and non-leap month ends", () => {
    const anchor = parseISO("2026-01-31");
    expect(calendarMonthDate(anchor, 2026, 1)).toBe("2026-02-28");
    expect(calendarMonthDate(anchor, 2028, 1)).toBe("2028-02-29");
    expect(calendarMonthDate(anchor, 2026, -1)).toBe("2025-12-31");
    expect(calendarMonthDate(anchor, 2026, 12)).toBe("2027-01-31");
  });

  it("preserves legacy anniversaries and can undo a birthday edit after a snapshot refresh", () => {
    const { tasks, lists, habits } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const original: Task = { ...tasks[0], title: "妈妈生日", kind: "event", anniversary: "lunar" };
    const refresh = (task: Task) => store.hydrateFromSnapshot({
      plannerInitialized: true, plannerLists: lists, plannerTasks: [structuredClone(task)], plannerHabits: habits,
    });
    refresh(original);
    expect(store.taskOf(original.id)).toMatchObject({ anniversaryKind: "anniversary", reminderDays: [0] });
    store.updateTask(original.id, { anniversaryKind: "birthday", reminderDays: [1, 7] }, { withUndo: true });
    refresh(store.taskOf(original.id)!);
    expect(store.undoLast()).toBe(true);
    expect(store.taskOf(original.id)).toMatchObject({ ...original, anniversaryKind: "anniversary", reminderDays: [0] });
  });

  it("reschedules timed and multi-day tasks without changing completed items or losing undo", () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const next = addDaysISO(td, 1);
    store.rescheduleTask("t-today", next);
    expect(store.taskOf("t-today")).toMatchObject({ date: next, time: "14:00", dur: 60 });
    store.rescheduleTask("t-today", null);
    expect(store.taskOf("t-today")).toMatchObject({ date: null, time: null });
    useToastStore.getState().toasts.at(-1)!.onUndo!();
    expect(store.taskOf("t-today")).toMatchObject({ date: next, time: "14:00" });
    store.rescheduleTask("t-multi", "2026-02-30");
    expect(store.taskOf("t-multi")?.date).toBe(td);
    store.rescheduleTask("t-multi", next);
    expect(store.taskOf("t-multi")).toMatchObject({ date: next, endDate: addDaysISO(next, 2) });
    store.toggleTask("t-multi");
    store.rescheduleTask("t-multi", null);
    expect(store.taskOf("t-multi")?.date).toBe(next);
  });

  it("uses the upcoming Saturday for weekend scheduling, even across a Sunday year boundary", () => {
    expect(taskDatePresets(parseISO("2026-12-26"))[2]).toEqual(["周末", "2026-12-26"]);
    expect(taskDatePresets(parseISO("2026-12-27"))[2]).toEqual(["下周六", "2027-01-02"]);
  });

  it("edits only changed habit settings and retains check-ins and order across reloads", async () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const water = store.habitOf("h-water")!;
    store.setUI({ habitSel: water.id });
    expect(renderTasks("/habits")).toContain('aria-label="编辑习惯"');
    storage.setAuthToken("test");
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    store.toggleHabitHeatmapDay(water.id, td);
    expect(store.updateHabit(water, { ...water, name: "饮水" })).toBe(true);
    const renamed = store.habitOf(water.id)!;
    expect(renamed).toMatchObject({ name: "饮水", log: { [td]: 8 }, beforeFill: { [td]: 3 } });
    expect(store.updateHabit(water, { ...water, name: "旧编辑" })).toBe(false);
    expect(store.updateHabit(renamed, { ...renamed, target: 0 })).toBe(false);
    expect(store.updateHabit(renamed, { ...renamed, target: 10, unit: "次" })).toBe(true);
    await apiRepository.flushQueue();
    expect((await storage.getSyncQueue()).map(({ method, body }) => [method, body])).toEqual([
      ["PATCH", { action: "fill", day: td, operationId: expect.any(String) }],
      ["PATCH", { action: "edit", name: "饮水", ifCurrent: { name: "喝水" }, operationId: expect.any(String) }],
      ["PATCH", { action: "edit", target: 10, unit: "次", ifCurrent: { target: 8, unit: "杯" }, operationId: expect.any(String) }],
    ]);
    store.resetStore();
    await store.loadCached();
    expect(store.habitOf(water.id)).toMatchObject({
      name: "饮水", target: 10, unit: "次", order: water.order, log: { [td]: 8 },
    });
    expect(store.habitOf(water.id)?.beforeFill).toEqual({});
  });

  it("keeps exact per-day counts on a conflict until the user chooses the server", async () => {
    const { td, habits } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    storage.setAuthToken("test");
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    store.toggleHabitCheck("h-water", td);
    expect(store.setHabitCount("h-water", td, 10, 4)).toBe(true);
    expect(store.setHabitCount("h-water", td, 1, 4)).toBe(false);
    expect(store.setHabitCount("h-water", td, -1, 10)).toBe(false);
    expect(store.setHabitCount("h-water", td, 1.5, 10)).toBe(false);
    expect(store.setHabitCount("h-water", addDaysISO(td, 1), 3, 0)).toBe(false);
    expect(store.setHabitCount("h-sleep", td, 4, 1)).toBe(false);
    await apiRepository.flushQueue();
    expect((await storage.getSyncQueue()).map((item) => item.body)).toEqual([
      { day: td, action: "increment", operationId: expect.any(String) },
      { day: td, action: "set", count: 10, expectedCount: 4, operationId: expect.any(String) },
    ]);
    store.resetStore();
    await store.loadCached();
    expect(store.habitOf("h-water")?.log[td]).toBe(10);
    const habit = { ...habits[1], log: { [td]: 6 } };
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ habit }))
      .mockResolvedValueOnce(Response.json({ code: "HABIT_CHANGED", habit, message: "次数已变更" }, { status: 409 }));
    await apiRepository.flushQueue();
    expect(store.habitOf("h-water")?.log[td]).toBe(10);
    expect(apiRepository.getEditConflict()).toMatchObject({ day: td, localCount: 10, remoteCount: 6 });
    expect(await storage.getSyncQueue()).toHaveLength(1);
    await apiRepository.resolveEditConflict(false);
    expect(store.habitOf("h-water")?.log[td]).toBe(6);
    expect(await storage.getSyncQueue()).toEqual([]);
  });

  it("keeps individual offline habit actions and applies the final server counts", async () => {
    const { td, habits } = seedHydratedPlanner();
    const yesterday = addDaysISO(td, -1);
    storage.setAuthToken("test");
    const store = usePlannerStore.getState();
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    store.toggleHabitCheck("h-water", td);
    store.toggleHabitCheck("h-water", td);
    store.toggleHabitHeatmapDay("h-water", yesterday);
    await apiRepository.flushQueue();
    const queued = await storage.getSyncQueue();
    expect(queued.map(({ method, body }) => [method, body])).toEqual([
      ["PATCH", { day: td, action: "increment", operationId: expect.any(String) }],
      ["PATCH", { day: td, action: "increment", operationId: expect.any(String) }],
      ["PATCH", { day: yesterday, action: "fill", operationId: expect.any(String) }],
    ]);
    expect(new Set(queued.map((item) => (item.body as { operationId: string }).operationId)).size).toBe(3);
    const serverLog = { [td]: 6, [yesterday]: 8, [addDaysISO(td, -2)]: 8 };
    globalThis.fetch = vi.fn(async () => {
      expect(store.habitOf("h-water")?.log).toEqual({ [td]: 5, [yesterday]: 8 });
      return Response.json({ habit: { ...habits[1], log: serverLog } });
    });
    await apiRepository.flushQueue();
    expect(store.habitOf("h-water")?.log).toEqual(serverLog);
    expect(await storage.getSyncQueue()).toEqual([]);
  });

  it("closes stale habit details and drops the cached card when another device deleted it", async () => {
    const { td } = seedHydratedPlanner();
    storage.setAuthToken("test");
    const store = usePlannerStore.getState();
    store.setUI({ habitSel: "h-water" });
    globalThis.fetch = vi.fn(async () => Response.json({ code: "HABIT_DELETED" }, { status: 404 }));
    store.toggleHabitCheck("h-water", td);
    await apiRepository.flushQueue();
    expect(store.habitOf("h-water")).toBeNull();
    expect(usePlannerStore.getState().ui.habitSel).toBeNull();
    expect((await storage.getPlannerSnapshot())?.habits.map((h) => h.id)).toEqual(["h-sleep"]);
  });

  it("does not overwrite a completed check-in with an older foreground snapshot", async () => {
    const { td, habits } = seedHydratedPlanner();
    storage.setAuthToken("test");
    const store = usePlannerStore.getState();
    const auth = useAuthStore.getState();
    const latest = { ...habits[1], log: { [td]: 4 } };
    globalThis.fetch = vi.fn(async () => Response.json({ habit: latest }));
    vi.spyOn(apiRepository, "fetchSnapshot").mockImplementation(async () => {
      store.toggleHabitCheck("h-water", td);
      await apiRepository.flushQueue();
      return { plannerHabits: habits } as Awaited<ReturnType<typeof apiRepository.fetchSnapshot>>;
    });
    const hydrate = vi.fn();
    useAuthStore.setState({ hydrateFromSnapshot: hydrate });
    try {
      await auth.refreshSnapshot();
      expect(hydrate).toHaveBeenCalledWith({ plannerHabits: [store.habitOf("h-sleep"), latest] });
    } finally {
      useAuthStore.setState({ hydrateFromSnapshot: auth.hydrateFromSnapshot });
    }
  });

  it("restores a partial heatmap count after reload and distinguishes an explicit reset", async () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    store.toggleHabitHeatmapDay("h-water", td);
    expect(store.habitOf("h-water")?.log[td]).toBe(8);
    store.resetStore();
    await store.loadCached();
    store.toggleHabitHeatmapDay("h-water", td);
    expect(store.habitOf("h-water")?.log[td]).toBe(3);
    store.toggleHabitHeatmapDay("h-water", td);
    store.toggleHabitCheck("h-water", td);
    expect(store.habitOf("h-water")?.log[td]).toBe(8);
    expect(store.setHabitCount("h-water", td, 0, 8)).toBe(true);
    store.toggleHabitHeatmapDay("h-water", td);
    store.toggleHabitHeatmapDay("h-water", td);
    store.toggleHabitCheck("h-water", addDaysISO(td, 1));
    expect(store.habitOf("h-water")?.log).toEqual({});
  });

  it("keeps original habit ordering when restoring two deletes in notification order", () => {
    const { habits } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const third = store.addHabit({ ...habits[0], name: "散步" });
    store.deleteHabit("h-water");
    store.deleteHabit("h-sleep");
    const [one, two] = useToastStore.getState().toasts.slice(-2);
    one.onUndo!();
    two.onUndo!();
    expect(usePlannerStore.getState().habits.map((h) => h.id)).toEqual(["h-sleep", "h-water", third.id]);
  });

  it("follows the selected week across months and labels heatmap progress with counts", () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    store.setUI({ habitSel: "h-water", habitDate: "2025-12-31" });
    expect(usePlannerStore.getState().ui.hmMonth).toBe("2025-12");
    store.setUI({ habitDate: td });
    expect(usePlannerStore.getState().ui.hmMonth).toBe(td.slice(0, 7));
    const html = renderTasks("/habits");
    expect(html).toContain("未完成，3/8杯");
    expect(html).toContain("点击加一，长按修改次数");
    expect(html).toContain("修改喝水次数");
    store.setHabitCount("h-water", td, 8, 3);
    expect(renderTasks("/habits")).toContain("已达标，修改次数");
  });

  it("enqueues cloud mutations for multi-day update, moveLateToToday, habit checks, list delete, and habit undo", async () => {
    const { td } = seedHydratedPlanner();
    storage.setAuthToken("ths_phase3_token");

    // Keep offline so we can inspect the exact coalesced mutation queue deterministically
    globalThis.fetch = vi
      .fn()
      .mockRejectedValue(new TypeError("offline")) as unknown as typeof fetch;

    // 1. Multi-day task resize + priority update with undo
    usePlannerStore.getState().updateTask(
      "t-multi",
      { endDate: addDaysISO(td, 4), pri: 3 },
      { toastMsg: "时长改为 5 天", withUndo: true }
    );
    const updatedMulti = usePlannerStore.getState().taskOf("t-multi");
    expect(updatedMulti?.endDate).toBe(addDaysISO(td, 4));
    expect(updatedMulti?.pri).toBe(3);

    // 2. Move late tasks to today
    const movedCount = usePlannerStore.getState().moveLateToToday();
    expect(movedCount).toBe(1);
    expect(usePlannerStore.getState().taskOf("t-late")?.date).toBe(td);

    // 3. Habit check increment & heatmap toggle
    usePlannerStore.getState().toggleHabitCheck("h-water", td);
    expect(usePlannerStore.getState().habitOf("h-water")?.log[td]).toBe(4);
    const yesterday = addDaysISO(td, -1);
    usePlannerStore.getState().toggleHabitHeatmapDay("h-sleep", yesterday);
    expect(usePlannerStore.getState().habitOf("h-sleep")?.log[yesterday]).toBe(1);

    // 4. Delete custom list -> orphan tasks move to inbox & view/tlScope reset
    usePlannerStore.getState().setUI({ view: "list:proj", tlScope: "proj" });
    usePlannerStore.getState().deleteList("proj");
    expect(usePlannerStore.getState().lists).toHaveLength(0);
    expect(usePlannerStore.getState().taskOf("t-today")?.list).toBe("inbox");
    expect(usePlannerStore.getState().ui.view).toBe("inbox");
    expect(usePlannerStore.getState().ui.tlScope).toBe("all");

    // 5. Undo restores just the deleted habit
    usePlannerStore.getState().deleteHabit("h-sleep");
    expect(usePlannerStore.getState().habits).toHaveLength(1);

    const undone = usePlannerStore.getState().undoLast();
    expect(undone).toBe(true);
    expect(usePlannerStore.getState().habits).toHaveLength(2);
    expect(usePlannerStore.getState().habitOf("h-sleep")?.name).toBe("早睡");

    await apiRepository.flushQueue();
    const queued = await storage.getSyncQueue();
    const paths = queued.map((m) => `${m.method} ${m.path}`);
    expect(paths).toContain("DELETE /planner/lists/proj");
    expect(paths).toContain("PATCH /planner/tasks/t-late");
    expect(paths).toContain("PUT /planner/habits/h-sleep");
    expect(paths.some((path) => path.includes("/bulk"))).toBe(false);
  });

  it("undoes the clicked notification only, preserving other edits and new tasks", async () => {
    seedHydratedPlanner();
    const store = usePlannerStore.getState();
    store.toggleTask("t-today");
    store.toggleTask("t-multi");
    const [first, second] = useToastStore.getState().toasts;
    const added = store.addTaskFromQuick("给家人寄明信片", { pri: 0 })!;
    store.updateTask("t-today", { title: "已改名", notes: "要保留", tags: ["新标签"] });
    first.onUndo!();
    expect(store.taskOf("t-today")).toMatchObject({
      done: false, doneAt: null, title: "已改名", notes: "要保留", tags: ["新标签"],
    });
    expect(store.taskOf("t-multi")?.done).toBe(true);
    first.onUndo!(); // Stale callbacks cannot consume another undo.
    expect(store.taskOf("t-multi")?.done).toBe(true);
    second.onUndo!();
    expect(store.taskOf("t-multi")?.done).toBe(false);
    expect(store.undoLast()).toBe(false);
    store.resetStore();
    await store.loadCached();
    expect(store.taskOf(added.id)).toEqual(added);
    expect(store.taskOf("t-today")?.notes).toBe("要保留");
  });

  it("patches only the changed fields on drag, completion and their undo", async () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    storage.setAuthToken("test-sync");
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    store.updateTask("t-today", { pri: 1 }, { withUndo: true, toastMsg: "拖动" });
    await apiRepository.flushQueue();
    store.undoLast();
    await apiRepository.flushQueue();
    store.toggleTask("t-multi");
    await apiRepository.flushQueue();
    store.undoLast();
    await apiRepository.flushQueue();
    const queue = await storage.getSyncQueue();
    expect(queue.map(({ method, path, body }) => [method, path, body])).toEqual([
      ["PATCH", "/planner/tasks/t-today", { pri: 1 }],
      ["PATCH", "/planner/tasks/t-today", { pri: 3, ifCurrent: { pri: 1 } }],
      ["PATCH", "/planner/tasks/t-multi", { done: true, doneAt: td }],
      ["PATCH", "/planner/tasks/t-multi", { done: false, doneAt: null, ifCurrent: { done: true, doneAt: td, kind: "todo" } }],
    ]);
  });

  it("keeps a pending creation when subsequent edits and undo queue offline", async () => {
    const store = usePlannerStore.getState();
    storage.setAuthToken("test-sync");
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    const task = store.createTask({ title: "草稿", pri: 3 });
    await apiRepository.flushQueue();
    store.updateTask(task.id, { title: "修改后的标题" });
    await apiRepository.flushQueue();
    store.toggleTask(task.id);
    await apiRepository.flushQueue();
    store.undoLast();
    await apiRepository.flushQueue();
    store.updateTask(task.id, { notes: "撤销之后" });
    await apiRepository.flushQueue();
    const queued = await storage.getSyncQueue();
    expect(queued.map((item) => item.method)).toEqual(["PUT", "PATCH", "PATCH"]);
    expect(queued[0].body).toMatchObject({ title: "修改后的标题", done: true, pri: 3 });
    expect(queued[1].body).toMatchObject({ done: false, ifCurrent: { done: true } });
    expect(queued[2].body).toEqual({ notes: "撤销之后" });
  });

  it("keeps later priority changes and never resurrects a deleted task on drag undo", () => {
    seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const drag = () => store.updateTask("t-today", { pri: 1 }, { withUndo: true, toastMsg: "拖动" });
    drag();
    store.updateTask("t-today", { pri: 2 });
    expect(store.undoLast()).toBe(false);
    expect(store.taskOf("t-today")?.pri).toBe(2);
    drag();
    const undoDrag = useToastStore.getState().toasts.at(-1)!.onUndo!;
    store.deleteTask("t-today");
    undoDrag();
    expect(store.taskOf("t-today")).toBeNull();
    expect(store.undoLast()).toBe(true);
    expect(store.taskOf("t-today")?.pri).toBe(1);
  });

  it("restores only tasks still in the inbox after deleting a list", () => {
    seedHydratedPlanner();
    const store = usePlannerStore.getState();
    store.deleteList("proj");
    const list = store.addList("新清单", "📒", "cream");
    store.updateTask("t-multi", { list: list.id });
    store.updateTask("t-today", { notes: "保留" });
    expect(store.undoLast()).toBe(true);
    expect(store.listOf(list.id)).toEqual(list);
    expect(store.taskOf("t-multi")?.list).toBe(list.id);
    expect(store.taskOf("t-today")).toMatchObject({ list: "proj", section: "开发", notes: "保留" });
  });

  it("keeps an offline list deletion before restoring its members", async () => {
    seedHydratedPlanner();
    const store = usePlannerStore.getState();
    storage.setAuthToken("test-sync");
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    store.deleteList("proj");
    await apiRepository.flushQueue();
    store.undoLast();
    await apiRepository.flushQueue();
    const queue = await storage.getSyncQueue();
    expect(queue.map((m) => [m.method, m.path])).toEqual([
      ["DELETE", "/planner/lists/proj"],
      ["PUT", "/planner/lists/proj"],
      ["PATCH", "/planner/tasks/t-today"],
      ["PATCH", "/planner/tasks/t-multi"],
    ]);
    expect(queue[2].body).toEqual({
      list: "proj", section: "开发", ifCurrent: { list: "inbox", section: null },
    });
  });

  it("does not undo scheduling when a later edit added a time to that date", () => {
    const store = usePlannerStore.getState();
    const task = store.createTask({ title: "晚餐" });
    store.updateTask(task.id, { date: todayISO() }, { withUndo: true });
    store.updateTask(task.id, { time: "18:30" });
    expect(store.undoLast()).toBe(false);
    expect(store.taskOf(task.id)).toMatchObject({ date: todayISO(), time: "18:30" });
  });

  it("reconciles a conflicting undo with the server without reverting later notes", async () => {
    const { tasks } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    storage.setAuthToken("test-sync");
    const success = () => new Response('{"ok":true}', { headers: { "content-type": "application/json" } });
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(success())
      .mockResolvedValueOnce(new Response(JSON.stringify({
        code: "TASK_CHANGED", task: { ...tasks[0], pri: 0 },
      }), { status: 409, headers: { "content-type": "application/json" } }))
      .mockResolvedValueOnce(success());
    store.updateTask("t-today", { pri: 1 }, { withUndo: true });
    await apiRepository.flushQueue();
    store.undoLast();
    store.updateTask("t-today", { notes: "新备注" });
    await apiRepository.flushQueue();
    expect(store.taskOf("t-today")).toMatchObject({ pri: 0, notes: "新备注" });
    expect((await storage.getPlannerSnapshot())?.tasks[0]).toMatchObject({ pri: 0, notes: "新备注" });
    expect(useToastStore.getState().toasts.at(-1)?.tone).toBe("error");
    expect(useToastStore.getState().toasts.some((t) => t.message === "已撤销")).toBe(false);
  });
});

describe("Task list navigation and recovery", () => {
  it("removes a deleted board from preferences and reopens its tasks in the inbox", async () => {
    seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const other = store.addList("保留的清单", "📋", "mint");
    const keep = `list:${other.id}`;
    store.setUI({
      view: "list:proj",
      prevView: "list:proj",
      listMode: { "list:proj": "kanban", [keep]: "kanban" },
      tlScope: "proj",
    });
    expect(renderTasks()).toContain('aria-label="看板列"');
    store.deleteList("proj");
    expect(usePlannerStore.getState().ui).toMatchObject({
      view: "inbox", prevView: "inbox", tlScope: "all",
    });
    expect(storage.getPlannerUiPrefs().listMode).toEqual({ [keep]: "kanban" });
    store.resetStore();
    expect(await store.loadCached()).toBe(true);
    expect(store.taskOf("t-today")).toMatchObject({ list: "inbox", section: null });
    expect(renderTasks()).toContain("接口联调评审");
    expect(renderTasks(`/tasks?view=${keep}`)).toContain('aria-label="看板列"');
  });

  it("repairs legacy board preferences on cache restore and ignores deleted list URLs", async () => {
    seedHydratedPlanner();
    storage.setPlannerUiPrefs({
      view: "list:gone", tlScope: "gone", sort: "pri",
      listMode: { "list:gone": "kanban", "list:proj": "kanban" },
    });
    const store = usePlannerStore.getState();
    store.resetStore();
    await store.loadCached();
    expect(storage.getPlannerUiPrefs()).toMatchObject({
      view: "inbox", tlScope: "all", sort: "pri",
    });
    expect(storage.getPlannerUiPrefs().listMode).toEqual({ "list:proj": "kanban" });
    expect(usePlannerStore.getState().ui.prevView).toBe("inbox");
    const html = renderTasks("/tasks?view=list%3Agone");
    expect(html).toContain("还没安排日期");
    expect(html).toContain("过期未处理事项");
    expect(html).not.toContain('aria-label="看板列"');
  });

  it("repairs the search return view when a sync removes a board", () => {
    seedHydratedPlanner();
    const store = usePlannerStore.getState();
    store.setUI({
      view: "search", search: "评审", prevView: "list:proj",
      listMode: { "list:proj": "kanban" }, tlScope: "proj",
    });
    store.hydrateFromSnapshot({
      plannerInitialized: true, plannerLists: [], plannerTasks: [], plannerHabits: [],
    });
    expect(usePlannerStore.getState().ui).toMatchObject({
      view: "search", search: "评审", prevView: "inbox", tlScope: "all",
    });
    expect(storage.getPlannerUiPrefs().view).toBe("inbox");
    expect(storage.getPlannerUiPrefs().listMode).toEqual({});
  });

  it("renders the inbox even before a stale board preference has been cleaned up", () => {
    seedHydratedPlanner();
    usePlannerStore.getState().setUI({
      view: "list:gone",
      listMode: { "list:gone": "kanban" },
    });
    const html = renderTasks();
    expect(html).toContain("还没安排日期");
    expect(html).toContain("过期未处理事项");
    expect(html).not.toContain('aria-label="看板列"');
    expect(html).not.toContain('aria-label="清单操作"');
  });
});

describe("Ignoring scheduled todos", () => {
  it("removes ignored schedules from daily and upcoming work but keeps the original list and dates", async () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const later = store.createTask({ title: "明日待办", date: addDaysISO(td, 1) });
    const event = store.createTask({ kind: "event", title: "今天的活动", date: td });
    const undated = store.createTask({ title: "没有日期" });
    for (const id of ["t-multi", later.id, event.id, undated.id]) store.setTaskIgnored(id, true);
    store.resetStore();
    await store.loadCached();
    expect(store.taskOf("t-multi")).toMatchObject({
      date: td, endDate: addDaysISO(td, 2), done: false, carryoverIgnored: true,
    });
    expect(store.taskOf(event.id)?.carryoverIgnored).toBeFalsy();
    expect(store.taskOf(undated.id)?.carryoverIgnored).toBeFalsy();
    expect(countOpenToday(usePlannerStore.getState().tasks)).toBe(2);
    expect(countScheduledTodos(usePlannerStore.getState().tasks, addDaysISO(td, 6))).toBe(2);
    for (const view of ["today", "next7"]) {
      const html = renderTasks(`/tasks?view=${view}`);
      expect(html).not.toContain("UI 设计");
      expect(html).not.toContain(later.title);
      expect(html).toContain(event.title);
    }
    expect(renderTasks("/tasks?view=list:proj")).toContain("UI 设计");
    store.setTaskIgnored("t-multi", false);
    expect(countOpenToday(usePlannerStore.getState().tasks)).toBe(3);
    expect(renderTasks("/tasks?view=today")).toContain("UI 设计");
    store.rescheduleTask(later.id, addDaysISO(td, 2));
    expect(renderTasks("/tasks?view=next7")).toContain(later.title);
  });

  it("changes completion to ignored atomically and restores the original completion day on undo", () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const doneAt = addDaysISO(td, -1);
    store.updateTask("t-late", { done: true, doneAt });
    storage.setAuthToken("test");
    const patch = vi.spyOn(apiRepository, "patchPlannerTask").mockResolvedValue();
    store.setTaskIgnored("t-late", true);
    const ignored = { done: false, doneAt: null, carryoverIgnored: true };
    const completed = { done: true, doneAt, carryoverIgnored: false };
    const schedule = { kind: "todo", date: addDaysISO(td, -2), endDate: null };
    expect(store.taskOf("t-late")).toMatchObject(ignored);
    expect(patch).toHaveBeenCalledExactlyOnceWith("t-late", ignored, { ...schedule, ...completed });
    expect(store.undoLast()).toBe(true);
    expect(store.taskOf("t-late")).toMatchObject(completed);
    expect(patch).toHaveBeenLastCalledWith("t-late", completed, { ...schedule, ...ignored });
  });
});

describe("Overdue task carryovers", () => {
  it("ignores one occurrence by id, keeps its original record and can restore it after reload", async () => {
    const { td, tasks } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const late = tasks[2];
    const other = store.createTask({ title: late.title, date: addDaysISO(td, -1) });
    expect(renderTasks()).toContain("忽略全部");
    store.setCarryoverIgnored([late.id], true);
    store.resetStore();
    await store.loadCached();
    expect(store.taskOf(late.id)).toMatchObject({
      date: late.date, list: "inbox", done: false, doneAt: null, carryoverIgnored: true,
    });
    expect(countOpenToday(usePlannerStore.getState().tasks)).toBe(3);
    for (const view of ["today", "next7"]) {
      const html = renderTasks(`/tasks?view=${view}`);
      expect(html).toContain(`忽略顺延：${other.title}，昨天`);
      expect(html).not.toContain(`忽略顺延：${late.title}，2 天前`);
    }
    expect(store.moveLateToToday()).toBe(1);
    expect(store.taskOf(other.id)?.date).toBe(td);
    expect(store.taskOf(late.id)?.date).toBe(late.date);
    expect(renderTasks()).not.toContain("顺延过来的");
    store.setUI({ sel: late.id });
    const inbox = renderTasks("/tasks?view=inbox");
    expect(inbox).toContain("恢复顺延");
    expect(inbox).not.toContain("忽略顺延：");
    store.setCarryoverIgnored([late.id], false);
    expect(renderTasks()).toContain("1 件逾期待处理");
  });

  it("ignores only overdue todos and reverses the group with one guarded undo", () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const date = addDaysISO(td, -3);
    const endDate = addDaysISO(td, -1);
    const span = store.createTask({ title: "出差", date, endDate });
    store.createTask({ title: "提醒", kind: "event", date });
    store.createTask({ title: "已完成", date, done: true });
    storage.setAuthToken("test");
    const patch = vi.spyOn(apiRepository, "patchPlannerTask").mockResolvedValue();
    store.setCarryoverIgnored(usePlannerStore.getState().tasks.map((task) => task.id), true);
    expect(patch).toHaveBeenCalledTimes(2);
    const schedule = { kind: "todo", done: false, date, endDate };
    expect(patch).toHaveBeenCalledWith(span.id, { carryoverIgnored: true }, {
      ...schedule, doneAt: null, carryoverIgnored: false,
    });
    expect(countOpenToday(usePlannerStore.getState().tasks)).toBe(2);
    expect(renderTasks()).not.toContain("忽略全部");
    useToastStore.getState().toasts.at(-1)!.onUndo!();
    expect(patch).toHaveBeenCalledWith(span.id, { carryoverIgnored: false }, { ...schedule, carryoverIgnored: true });
    expect(renderTasks()).toContain("2 件逾期待处理");
  });

  it("keeps another device's ignore when a stale move conflicts", async () => {
    const { tasks } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    storage.setAuthToken("test-sync");
    const ignored = { ...tasks[2], carryoverIgnored: true };
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      Response.json({ code: "TASK_CHANGED", task: ignored }, { status: 409 })
    );
    expect(store.moveLateToToday()).toBe(1);
    await apiRepository.flushQueue();
    expect(store.taskOf(ignored.id)).toMatchObject({ date: ignored.date, carryoverIgnored: true });
    expect(store.moveLateToToday()).toBe(0);
    expect(store.undoLast()).toBe(false);
  });

  it("limits ignore to the original dates and preserves it through unrelated edits and reschedule undo", () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    store.setCarryoverIgnored(["t-late"], true);
    store.updateTask("t-late", { notes: "保留备注" });
    expect(store.taskOf("t-late")?.carryoverIgnored).toBe(true);
    store.rescheduleTask("t-late", addDaysISO(td, -1));
    expect(renderTasks()).toContain("1 件逾期待处理");
    store.undoLast();
    expect(store.taskOf("t-late")).toMatchObject({
      carryoverIgnored: true, date: addDaysISO(td, -2), notes: "保留备注",
    });
    store.toggleTask("t-late");
    expect(store.taskOf("t-late")?.carryoverIgnored).toBe(false);
  });
});

describe("Today's tasks and quick add", () => {
  it("only offers the first-task hint on a genuinely empty day", () => {
    const store = usePlannerStore.getState();
    const td = todayISO();
    const empty = renderTasks();
    expect(empty).toContain("今天还没有安排");
    expect(empty).toContain("写下第一件事");
    const late = store.createTask({ title: "交周报", date: addDaysISO(td, -1) });
    let html = renderTasks();
    expect(html).toContain("1 件逾期待处理");
    expect(html).not.toContain("今天还没有安排");
    expect(html).not.toContain("今天进行中");
    const today = store.createTask({ title: "买花", date: td });
    store.toggleTask(today.id);
    html = renderTasks();
    expect(html).toContain('aria-valuenow="50"');
    expect(html).toContain("1 件逾期待处理");
    expect(html).not.toContain("都完成了");
    store.toggleTask(late.id);
    html = renderTasks();
    expect(html).toContain('aria-valuenow="100"');
    expect(html).toContain("今天的 2 件都完成了");
    expect(html).not.toContain("今天进行中");
    expect(html).not.toContain("写下第一件事");
    expect(html).toContain("今天完成的");
  });

  it("keeps quick-add minutes and priority through creation and reload", async () => {
    const store = usePlannerStore.getState();
    const ctx = { date: todayISO() };
    const raw = "明天 9:30 去菜市场买菜 #采购 !高";
    const preview = parseQuick(raw, ctx);
    expect(preview).toMatchObject({ time: "09:30", pri: 3, tags: ["采购"] });
    const task = store.addTaskFromQuick(raw, ctx)!;
    store.resetStore();
    await store.loadCached();
    const saved = store.taskOf(task.id)!;
    expect(saved).toMatchObject(preview);
    expect(whenLabel(saved).text).toBe("明天 09:30");
    expect(renderTasks("/tasks?view=f:high")).toContain("去菜市场买菜");
  });
});

describe("Calendar task creation and navigation", () => {
  it("defaults only past days to events across a year boundary", () => {
    const today = "2027-01-01";
    expect(defaultCalendarEntryMode("2026-12-31", today)).toBe("event");
    expect(defaultCalendarEntryMode(today, today)).toBe("todo");
    expect(defaultCalendarEntryMode("2027-01-02", today)).toBe("todo");
  });

  it("saves a past event in one write without affecting completed or active todos", async () => {
    const store = usePlannerStore.getState;
    const td = todayISO();
    const date = addDaysISO(td, -1);
    storage.setAuthToken("test-calendar");
    const write = vi.spyOn(apiRepository, "upsertPlannerTask").mockResolvedValue();
    const entry = store().addCalendarEntry({ mode: "event", date, title: " 逛书展 ", notes: " 买了两本书 " })!;
    expect(entry).toMatchObject({
      title: "逛书展", notes: "买了两本书", date, kind: "event", done: false, doneAt: null, created: td,
      list: "inbox", endDate: null, time: null,
    });
    expect(write).toHaveBeenCalledExactlyOnceWith(entry);
    expect(store().ui.calDate).toBe(date);
    expect(renderTasks("/calendar?view=days3")).toContain("逛书展");
    expect(renderTasks("/tasks?view=today")).toContain("今天还没有安排");
    expect(renderTasks("/tasks?view=today")).not.toContain("逛书展");
    const completed = renderTasks("/tasks?view=done");
    expect(completed).not.toContain("逛书展");
    expect(renderTasks("/tasks?view=events")).toContain("往日事件");
    expect(whenLabel(entry).text).not.toContain("09:00");
    store().resetStore();
    await store().loadCached();
    expect(store().taskOf(entry.id)).toEqual(entry);
  });

  it("rejects empty and impossible events and keeps future timeline entries visible", () => {
    const { td, tasks } = seedHydratedPlanner();
    const store = usePlannerStore.getState;
    store().setUI({ calView: "timeline", tlScope: "proj", tlOnlyMulti: true });
    const tomorrow = addDaysISO(td, 1);
    const event = { mode: "event", title: "确认选题", date: tomorrow, notes: "" } as const;
    for (const date of ["", "2024-02-30"]) {
      expect(store().addCalendarEntry({ ...event, date })).toBeNull();
    }
    expect(store().addCalendarEntry({ ...event, title: " " })).toBeNull();
    expect(store().tasks).toEqual(tasks);
    expect(store().ui.tlOnlyMulti).toBe(true);
    const entry = store().addCalendarEntry(event);
    expect(entry).toMatchObject({ list: "proj", date: tomorrow, kind: "event", doneAt: null, endDate: null });
    expect(renderTasks("/calendar?view=timeline&scope=proj")).toContain("确认选题");
  });

  it.each(["todo", "event"] as const)("validates and saves optional end dates for %s entries", async (mode) => {
    const store = usePlannerStore.getState();
    const entry = { mode, title: "跨年旅行", date: "2026-12-31", time: "10:15" };
    for (const endDate of ["2026-12-30", "2027-02-29"]) {
      expect(store.addCalendarEntry({ ...entry, endDate })).toBeNull();
    }
    expect(usePlannerStore.getState().tasks).toHaveLength(0);
    expect(store.addCalendarEntry(entry)?.endDate).toBeNull();
    expect(store.addCalendarEntry({ ...entry, endDate: entry.date })?.endDate).toBeNull();
    const saved = store.addCalendarEntry({ ...entry, endDate: "2027-01-02" })!;
    store.resetStore();
    await store.loadCached();
    expect(store.taskOf(saved.id)).toMatchObject({
      kind: mode, date: entry.date, endDate: "2027-01-02", time: entry.time,
    });
  });

  it("keeps the clicked slot and the visible range for both kinds of entry", () => {
    const store = usePlannerStore.getState;
    const date = todayISO();
    const start = addDaysISO(date, -1);
    const tomorrow = addDaysISO(date, 1);
    store().setUI({ calView: "days3", calDate: start });
    expect(store().addCalendarEntry({ mode: "todo", title: "出发", date: tomorrow, time: "08:30" }))
      .toMatchObject({ done: false, doneAt: null, date: tomorrow, time: "08:30" });
    expect(store().addCalendarEntry({ mode: "event", title: "订票", date, time: "14:00" }))
      .toMatchObject({ kind: "event", done: false, doneAt: null, date, time: "14:00" });
    expect(store().ui.calDate).toBe(start);
    expect(store().addCalendarEntry({ mode: "todo", title: "未完成的事", date: start }))
      .toMatchObject({ done: false, doneAt: null, date: start });
  });

  it("discards only untouched drafts without syncing or deleting a task on focus changes", async () => {
    const { td, tasks } = seedHydratedPlanner();
    const store = usePlannerStore.getState;
    storage.setAuthToken("test-calendar");
    const write = vi.spyOn(apiRepository, "upsertPlannerTask").mockResolvedValue();
    const remove = vi.spyOn(apiRepository, "deletePlannerTask").mockResolvedValue();
    store().startTask({ date: td, time: "14:00" });
    const id = store().ui.sel!;
    store().updateTask(id, { title: " ", pri: 3 });
    store().setUI({ calDate: td });
    expect(store().taskOf(id)).toMatchObject({ time: "14:00", pri: 3 });
    store().setUI({ sel: "t-today" });
    expect(store().taskOf(id)).toBeNull();
    expect(store().tasks).toEqual(tasks);
    expect((await storage.getPlannerSnapshot())?.tasks).toEqual(tasks);
    expect(store().undoStack).toHaveLength(0);
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();

    store().updateTask("t-today", { title: "", tags: [] });
    store().setUI({ sel: null });
    expect(store().taskOf("t-today")).toBeTruthy();
  });

  it.each([
    { title: "写标题" },
    { notes: "先写备注" },
    { tags: ["计划"] },
    { items: [{ id: "sub", text: "第一步", done: false }] },
  ])("saves a scoped draft once it contains %o", (content) => {
    const { td, tasks } = seedHydratedPlanner();
    const store = usePlannerStore.getState;
    store().setUI({ calView: "timeline", calDate: td, tlScope: "proj" });
    store().startCalendarTask();
    const id = store().ui.sel!;
    store().updateTask(id, { pri: 2 });
    store().updateTask(id, content);
    store().updateTask(id, { time: "09:30" });
    store().setUI({ sel: null });
    expect(store().taskDraft).toBeNull();
    expect(store().tasks).toHaveLength(tasks.length + 1);
    expect(store().taskOf(id)).toMatchObject({
      ...content, date: td, endDate: addDaysISO(td, 1), time: "09:30", list: "proj", pri: 2,
    });
  });

  it("falls back to inbox outside a valid timeline scope", () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState;
    store().setUI({ calView: "timeline", tlScope: "missing" });
    store().startCalendarTask();
    expect(store().taskDraft?.list).toBe("inbox");
    store().setUI({ calView: "agenda", tlScope: "proj", calDate: addDaysISO(td, 14) });
    store().startCalendarTask();
    expect(store().taskDraft).toMatchObject({ list: "inbox", date: addDaysISO(td, 14), endDate: null });
  });

  it.each(["/calendar", "/calendar?view=agenda"])(
    "uses three days for old desktop agenda preferences or links at %s",
    (path) => {
      const { td } = seedHydratedPlanner();
      usePlannerStore.getState().setUI({
        calView: path.includes("?") ? "month" : "agenda",
        calDate: td,
      });
      const html = renderTasks(path);
      expect(html).not.toContain("<span>日程</span>");
      expect(html).toMatch(/aria-pressed="true"[^>]*><span>3 日<\/span>/);
      expect(html).toContain("接口联调评审");
    }
  );

  it("keeps agenda on wide native screens", () => {
    vi.spyOn(device, "isNativePlatform").mockReturnValue(true);
    const html = renderTasks("/calendar?view=agenda");
    expect(html).toMatch(/aria-pressed="true"[^>]*><span>日程<\/span>/);
    expect(html).toContain("这段时间没有日程");
  });

  it("shows the actual empty fortnight on mobile and offers creation on its first day", () => {
    vi.spyOn(media, "useMediaQuery").mockReturnValue(true);
    usePlannerStore.getState().setUI({ calDate: "2026-12-31" });
    const html = renderTasks("/calendar?view=agenda");
    expect(html).toContain("这段时间没有日程");
    expect(html).toContain("2026年12月31日–2027年1月13日");
    expect(html).toContain("为12月31日添加事项");
  });

  it("opens mobile calendar navigation from the date and keeps paging and creation on the toolbar", () => {
    vi.spyOn(media, "useMediaQuery").mockReturnValue(true);
    usePlannerStore.getState().setUI({ calDate: "2026-12-17" });
    const html = renderTasks("/calendar?view=agenda");
    expect(html).toContain('aria-label="12月17–30日，切换日历视图');
    expect(html).not.toContain('aria-label="日历视图"');
    expect(html).toContain('aria-label="上一段"');
    expect(html).toContain('aria-label="下一段"');
    expect(html).toContain("回到今天");
    expect(html).not.toContain("补记");
    expect(html).toContain("事件");
    expect(html).toContain('aria-label="新建待办"');
    usePlannerStore.getState().setUI({ calDate: "2026-12-31" });
    expect(renderTasks("/calendar?view=agenda")).toContain('aria-label="12/31–1/13，切换日历视图');
  });

  it("shows only the selected day's tasks on mobile, including cross-month spans", () => {
    vi.spyOn(media, "useMediaQuery").mockReturnValue(true);
    const { tasks, lists } = seedHydratedPlanner();
    usePlannerStore.getState().hydrateFromSnapshot({
      plannerInitialized: true,
      plannerLists: lists,
      plannerTasks: [
        { ...tasks[1], date: "2026-12-30", endDate: "2027-01-02" },
        { ...tasks[0], date: "2027-01-02" },
        { ...tasks[2], date: "2026-12-31" },
      ],
      plannerHabits: [],
    });
    usePlannerStore.getState().setUI({ calDate: "2027-01-01" });
    const html = renderTasks("/calendar?view=month");
    expect(html).toContain('title="跳转到指定年月"');
    expect(html).toContain('aria-label="打开迷你日历与待安排"');
    expect(html).toContain('aria-label="1月1日，1 项日程" aria-pressed="true"');
    expect(html).toContain("1月2日，2 项日程");
    expect(html).toContain("为1月1日添加事项");
    expect(html).toContain("从1月1日查看 3 日");
    expect(html).toContain("本月日程");
    expect(html.match(/>UI 设计</g)).toHaveLength(1);
    expect(html).toContain('aria-label="完成：UI 设计"');
    expect(html).not.toContain("接口联调评审");
    expect(html).not.toContain("过期未处理事项");
    usePlannerStore.getState().setUI({ calDate: "2027-01-02" });
    expect(renderTasks("/calendar?view=month")).toContain("接口联调评审");
  });

  it("requests a fresh scroll on repeated date selection but not on unrelated changes", () => {
    const store = usePlannerStore.getState;
    const calDate = store().ui.calDate;
    const before = store().calendarFocusRequest;
    store().setUI({ calDate });
    store().setUI({ calDate });
    store().setUI({ tlOnlyMulti: true });
    expect(store().calendarFocusRequest).toBe(before + 2);
  });
});

describe("Phase 3 routed Planner pages & URL deep-link sync", () => {
  it("renders /tasks Today view from hydrated usePlannerStore", () => {
    seedHydratedPlanner();
    const html = renderTasks();
    expect(html).toContain("今日");
    expect(html).toContain("安排");
    expect(html).toContain('id="rike-quick"');
    expect(html).toContain("接口联调评审");
    expect(html).toContain("过期未处理事项");
  });

  it("deep-links /tasks?view=list:proj to custom list with timeline action", () => {
    seedHydratedPlanner();
    const html = renderTasks("/tasks?view=list:proj");
    expect(html).toContain("项目跟踪");
    expect(html).toContain("时间线查看");
    expect(html).toContain("UI 设计");
  });

  it("deep-links /calendar?view=timeline&scope=proj to section swimlanes", () => {
    seedHydratedPlanner();
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/calendar?view=timeline&scope=proj"] },
        React.createElement(AppRoutes)
      )
    );
    expect(html).toContain("分组泳道");
    expect(html).toContain("UI 设计");
    expect(html).toContain("打开「项目跟踪」清单");
  });

  it("renders /matrix four quadrants from usePlannerStore", () => {
    seedHydratedPlanner();
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/matrix"] },
        React.createElement(AppRoutes)
      )
    );
    expect(html).toContain("重要且紧急");
    expect(html).toContain("重要不紧急");
    expect(html).toContain("紧急不重要");
    expect(html).toContain("不紧急不重要");
    expect(html.match(/<form /g)).toHaveLength(4);
    expect(html.match(/enterKeyHint="done"/gi)).toHaveLength(4);
    expect(html).toContain('aria-label="完成任务：接口联调评审"');
    expect(html).toContain('aria-label="改期：接口联调评审');
    expect(html).toContain("接口联调评审");
  });

  it("shows all unfinished tasks even after restoring the old seven-day matrix filter", () => {
    const oldPrefs = { view: "inbox", quadScope: "week" };
    storage.setPlannerUiPrefs(oldPrefs);
    const store = usePlannerStore.getState();
    store.resetStore();
    const { td } = seedHydratedPlanner();
    store.createTask({ title: "下月复盘", date: addDaysISO(td, 30), pri: 2 });
    store.createTask({ title: "未定日期的计划", pri: 0 });
    store.createTask({ title: "已完成的计划", date: td, done: true });

    const html = renderTasks("/matrix");
    expect(html).not.toContain("四象限范围");
    expect(html).not.toContain("7 天内到期");
    expect(html).toContain("过期未处理事项");
    expect(html).toContain("下月复盘");
    expect(html).toContain("未定日期的计划");
    expect(html).toContain('aria-label="安排日期：未定日期的计划"');
    expect(html).not.toContain("已完成的计划");

    store.setUI({ module: "matrix" });
    expect(storage.getPlannerUiPrefs()).not.toHaveProperty("quadScope");
    expect(storage.getPlannerUiPrefs().view).toBe("inbox");
  });

  it("renders /habits cards and progress counts from usePlannerStore", () => {
    seedHydratedPlanner();
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/habits"] },
        React.createElement(AppRoutes)
      )
    );
    expect(html).toContain("习惯");
    expect(html).toContain("早睡");
    expect(html).toContain("喝水");
    expect(html).toContain("3/8 杯");
  });
});

describe("Calendar events", () => {
  it("keeps legacy tasks actionable and excludes events from progress, overdue, done and matrix", async () => {
    const { td, tasks } = seedHydratedPlanner();
    const store = usePlannerStore.getState;
    const legacy = { ...tasks[0], kind: undefined };
    store().hydrateFromSnapshot({ plannerTasks: [legacy], plannerLists: [], plannerHabits: [], plannerInitialized: true });
    expect(store().taskOf(legacy.id)?.kind).toBe("todo");
    const write = vi.spyOn(apiRepository, "upsertPlannerTask").mockResolvedValue();
    storage.setAuthToken("test-notice");
    const past = addDaysISO(td, -2);
    const entry = store().addCalendarEntry({ title: "  开幕式  ", date: td, time: "08:30", mode: "event" })!;
    expect(entry).toMatchObject({ title: "开幕式", kind: "event", done: false, doneAt: null, time: "08:30" });
    expect(write).toHaveBeenCalledExactlyOnceWith(entry);
    storage.setAuthToken("");
    const old = store().addCalendarEntry({ title: "过去的事件", date: past, mode: "event" })!;
    expect(whenLabel(old).late).toBe(false);
    expect(store().moveLateToToday()).toBe(0);
    expect(store().taskOf(old.id)?.date).toBe(past);
    store().toggleTask(entry.id);
    store().rescheduleTask(entry.id, null);
    expect(store().taskOf(entry.id)).toEqual(entry);
    expect(countOpenToday(store().tasks)).toBe(1);
    expect(renderTasks("/tasks?view=today")).toContain("今日事件");
    expect(renderTasks("/tasks?view=events")).toContain("开幕式");
    expect(renderTasks("/tasks?view=next7")).toContain("开幕式");
    expect(renderTasks("/matrix")).not.toContain("开幕式");
    expect(renderTasks("/tasks?view=done")).not.toContain("过去的事件");
    store().toggleTask(legacy.id);
    expect(renderTasks("/tasks?view=today")).toContain('aria-valuenow="100"');
    store().resetStore();
    await store().loadCached();
    expect(store().taskOf(entry.id)).toEqual(entry);
    expect(store().taskOf(old.id)).toEqual(old);
  });

  it("preserves quick input, rescheduling, deletion and safe conversion undo", () => {
    const { td } = seedHydratedPlanner();
    const store = usePlannerStore.getState();
    const quick = parseQuick("明天 14:30 演出 #出行", { list: "proj" });
    const event = store.addCalendarEntry({ mode: "event", date: td, title: quick.title, time: quick.time, quick })!;
    expect(event).toMatchObject({ date: td, title: "演出", list: "proj", tags: ["出行"], time: "14:30" });
    expect(store.addCalendarEntry({ mode: "event", date: td, title: "无效时间", time: "24:00" })).toBeNull();
    store.rescheduleTask(event.id, addDaysISO(td, 1));
    expect(store.taskOf(event.id)?.time).toBe("14:30");
    expect(store.undoLast()).toBe(true);
    store.deleteTask(event.id);
    expect(store.taskOf(event.id)).toBeNull();
    expect(store.undoLast()).toBe(true);
    expect(store.taskOf(event.id)).toMatchObject({ date: td, kind: "event" });
    store.updateTask(event.id, { kind: "todo" }, { withUndo: true });
    expect(store.undoLast()).toBe(true);
    expect(store.taskOf(event.id)?.kind).toBe("event");
    store.updateTask(event.id, { kind: "todo" }, { withUndo: true });
    store.updateTask(event.id, { date: null });
    expect(store.undoLast()).toBe(false);
    expect(store.taskOf(event.id)).toMatchObject({ kind: "todo", date: null });
  });
});
