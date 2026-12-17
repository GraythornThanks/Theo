import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRepository } from "@/adapters/apiRepository";
import * as device from "@/adapters/device";
import { storage } from "@/adapters/storage";
import { AppRoutes } from "@/App";
import { addDaysISO, parseQuick, todayISO, whenLabel } from "@/lib/dates";
import * as media from "@/lib/useMediaQuery";
import { useAuthStore } from "@/stores/authStore";
import { usePlannerStore } from "@/stores/plannerStore";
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

describe("Phase 3 cloud-synced plannerStore mutations & undo", () => {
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

    // 5. Delete habit -> undoLast restores habit and enqueues POST /planner/habits/bulk (replace)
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
    expect(paths).toContain("POST /planner/tasks/bulk");
    expect(paths).toContain("POST /planner/habits/bulk");
    const habitBulk = queued.find((m) => m.path === "/planner/habits/bulk");
    expect((habitBulk?.body as { mode: string }).mode).toBe("replace");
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
    expect(html).toContain("为12月31日添加任务");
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
    expect(html).toContain('aria-label="新建任务"');
    usePlannerStore.getState().setUI({ calDate: "2026-12-31" });
    expect(renderTasks("/calendar?view=agenda")).toContain('aria-label="12/31–1/13，切换日历视图');
  });

  it("marks each covered day and lists a cross-month task just once on mobile", () => {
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
    expect(html).toContain("1月1日，1 项任务，查看 3 日");
    expect(html).toContain("1月2日，2 项任务，查看 3 日");
    expect(html).toContain("本月日程");
    expect(html.match(/UI 设计/g)).toHaveLength(1);
    expect(html).toContain("接口联调评审");
    expect(html).not.toContain("过期未处理事项");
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
