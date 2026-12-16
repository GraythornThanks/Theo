import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRepository } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";
import { AppRoutes } from "@/App";
import { addDaysISO, todayISO } from "@/lib/dates";
import { useAuthStore } from "@/stores/authStore";
import { usePlannerStore } from "@/stores/plannerStore";
import { useToastStore } from "@/stores/toastStore";
import type { Habit, Task, TaskList } from "@/types/planner";

const originalFetch = globalThis.fetch;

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

describe("Phase 3 routed Planner pages & URL deep-link sync", () => {
  it("renders /tasks Today view from hydrated usePlannerStore", () => {
    seedHydratedPlanner();
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/tasks"] },
        React.createElement(AppRoutes)
      )
    );
    expect(html).toContain("今日");
    expect(html).toContain("安排");
    expect(html).toContain('id="rike-quick"');
    expect(html).toContain("接口联调评审");
    expect(html).toContain("过期未处理事项");
  });

  it("deep-links /tasks?view=list:proj to custom list with timeline action", () => {
    seedHydratedPlanner();
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/tasks?view=list:proj"] },
        React.createElement(AppRoutes)
      )
    );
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
