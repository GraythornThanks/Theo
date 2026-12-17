import { useSyncExternalStore } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiRepository } from "@/adapters/apiRepository";
import { storage, type PlannerUiPrefs } from "@/adapters/storage";
import {
  addDays,
  addDaysISO,
  coversDate,
  dateText,
  diffDays,
  effectiveEndDate,
  isLate,
  iso,
  parseISO,
  parseQuick,
  startOfWeek,
  todayISO,
  uid,
  weekendRange,
  type QuickContext,
} from "@/lib/dates";
import {
  INBOX_LIST,
  PASTEL_ORDER,
  type CalendarView,
  type Habit,
  type PastelKey,
  type PlannerSnapshotCache,
  type Task,
  type TaskList,
  type ThemeMode,
  type UIState,
} from "@/types/planner";
import type { SpaceSnapshotPayload } from "@/types/kitchen";
import { toast } from "./toastStore";

export interface FilterDef {
  id: string;
  name: string;
  emoji: string;
  fn: (t: Task) => boolean;
  ctx: () => QuickContext;
}

export const BUILTIN_FILTERS: FilterDef[] = [
  {
    id: "high",
    name: "高优先级",
    emoji: "⚡",
    fn: (t) => t.pri === 3,
    ctx: () => ({ pri: 3 }),
  },
  {
    id: "multi",
    name: "跨日任务",
    emoji: "🗓",
    fn: (t) => Boolean(t.date && t.endDate && t.endDate > t.date),
    ctx: () => ({ date: todayISO(), endDate: iso(addDays(new Date(), 2)) }),
  },
  {
    id: "nodate",
    name: "还没定日期",
    emoji: "⏳",
    fn: (t) => !t.date,
    ctx: () => ({}),
  },
  {
    id: "weekend",
    name: "这个周末",
    emoji: "🌿",
    fn: (t) => {
      const [a, b] = weekendRange();
      const end = effectiveEndDate(t);
      return Boolean(t.date && end && end >= a && t.date <= b);
    },
    ctx: () => ({ date: weekendRange()[0] }),
  },
];

export function countOpenToday(tasks: Task[]): number {
  const td = todayISO();
  return tasks.filter(
    (t) => !t.done && t.date && (coversDate(t, td) || isLate(t, td))
  ).length;
}

export function computeAllTags(tasks: Task[]): string[] {
  const set = new Set<string>();
  for (const t of tasks) {
    for (const g of t.tags) set.add(g);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "zh"));
}

export function computeVisibleCalRange(
  calDate: string,
  calView: CalendarView,
  tlSpan: 7 | 14
): [string, string] {
  const d = parseISO(calDate);
  if (calView === "month") {
    return [
      iso(new Date(d.getFullYear(), d.getMonth(), 1)),
      iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
    ];
  }
  if (calView === "week") {
    const s = startOfWeek(d);
    return [iso(s), iso(addDays(s, 6))];
  }
  if (calView === "days3") {
    return [calDate, iso(addDays(d, 2))];
  }
  if (calView === "timeline") {
    const s = startOfWeek(d);
    return [iso(s), iso(addDays(s, tlSpan - 1))];
  }
  return [calDate, iso(addDays(d, 13))];
}

export type PlannerDialogKey = null | "list" | "habit" | "confirm-reset";

interface PlannerUndoSnapshot {
  lists: TaskList[];
  tasks: Task[];
  habits: Habit[];
  label: string;
}

export interface PlannerStoreState {
  initialized: boolean;
  lists: TaskList[];
  tasks: Task[];
  habits: Habit[];
  theme: ThemeMode;
  ui: UIState;
  taskDraft: Task | null;
  calendarFocusRequest: number;
  mobileDrawerOpen: boolean;
  dialog: PlannerDialogKey;
  srMessage: string;
  activeDragTaskId: string | null;
  undoStack: PlannerUndoSnapshot[];
  // Hydration & cache
  hydrateFromSnapshot: (
    payload: Pick<
      SpaceSnapshotPayload,
      "plannerInitialized" | "plannerLists" | "plannerTasks" | "plannerHabits"
    >
  ) => void;
  loadCached: () => Promise<boolean>;
  resetStore: () => void;
  // UI & shell state
  setUI: (patch: Partial<UIState> | ((prev: UIState) => Partial<UIState>)) => void;
  setTheme: (theme: ThemeMode) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setDialog: (dialog: PlannerDialogKey) => void;
  announce: (msg: string) => void;
  setActiveDragTaskId: (id: string | null) => void;
  // Lookups
  listOf: (id: string) => TaskList;
  taskOf: (id: string | null) => Task | null;
  habitOf: (id: string | null) => Habit | null;
  // Task actions
  startTask: (defaults: Pick<Partial<Task>, "date" | "endDate" | "time" | "list" | "section">) => void;
  startCalendarTask: () => void;
  createTask: (partial: Partial<Task> & { title: string }) => Task;
  addTaskFromQuick: (raw: string, ctx?: QuickContext) => Task | null;
  updateTask: (
    id: string,
    patch: Partial<Task>,
    options?: { toastMsg?: string; withUndo?: boolean }
  ) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  duplicateTask: (id: string) => Task | null;
  moveLateToToday: () => number;
  // List actions
  addList: (name: string, emoji: string, pastel: PastelKey) => TaskList;
  addSection: (listId: string, sectionName: string) => void;
  deleteList: (listId: string) => void;
  // Habit actions
  addHabit: (habit: Omit<Habit, "id" | "log">) => Habit;
  toggleHabitCheck: (habitId: string, ds: string) => void;
  toggleHabitHeatmapDay: (habitId: string, ds: string) => void;
  deleteHabit: (habitId: string) => void;
  // Undo & demo
  undoLast: () => boolean;
  resetDemoData: () => Promise<void>;
}

function createInitialUI(): UIState {
  const prefs = storage.getPlannerUiPrefs();
  const view = typeof prefs.view === "string" && prefs.view && prefs.view !== "search"
    ? prefs.view
    : "today";
  const td = todayISO();
  const savedTheme = storage.getTheme();
  return {
    module: "tasks",
    view,
    prevView: view,
    calView: prefs.calView ?? "month",
    tlScope: prefs.tlScope ?? "all",
    tlSpan: prefs.tlSpan === 14 ? 14 : 7,
    tlOnlyMulti: Boolean(prefs.tlOnlyMulti),
    collapsed: prefs.collapsed ?? {},
    sort: prefs.sort ?? "time",
    listMode: prefs.listMode ?? {},
    calDate: td,
    habitDate: td,
    hmMonth: td.slice(0, 7),
    sel: null,
    habitSel: null,
    search: "",
    theme: savedTheme,
  };
}

function persistPlannerUi(ui: UIState): void {
  const prefs: PlannerUiPrefs = {
    view: ui.view === "search" ? ui.prevView || "today" : ui.view,
    calView: ui.calView,
    tlScope: ui.tlScope,
    tlSpan: ui.tlSpan,
    tlOnlyMulti: ui.tlOnlyMulti,
    collapsed: ui.collapsed,
    sort: ui.sort,
    listMode: ui.listMode,
  };
  storage.setPlannerUiPrefs(prefs);
}

// Preferences and lists are restored separately. Only validate references once
// the actual lists are available, including after a deletion on another device.
function reconcileListPrefs(ui: UIState, lists: TaskList[]): UIState {
  const listViews = new Set(lists.map((list) => `list:${list.id}`));
  const resolveView = (view: string) =>
    view.startsWith("list:") && !listViews.has(view) ? "inbox" : view;
  const view = resolveView(ui.view);
  const prevView = resolveView(ui.prevView);
  const tlScope = listViews.has(`list:${ui.tlScope}`) ? ui.tlScope : "all";
  const modes = Object.entries(ui.listMode);
  const validModes = modes.filter(
    ([key, mode]) => listViews.has(key) && (mode === "list" || mode === "kanban")
  );
  if (
    view === ui.view && prevView === ui.prevView &&
    tlScope === ui.tlScope && modes.length === validModes.length
  ) return ui;

  const next = { ...ui, view, prevView, tlScope, listMode: Object.fromEntries(validModes) };
  persistPlannerUi(next);
  return next;
}

function persistPlannerCache(state: {
  initialized: boolean;
  lists: TaskList[];
  tasks: Task[];
  habits: Habit[];
}): void {
  const cache: PlannerSnapshotCache = {
    initialized: state.initialized,
    lists: state.lists,
    tasks: state.tasks,
    habits: state.habits,
    cachedAt: new Date().toISOString(),
  };
  void storage.setPlannerSnapshot(cache);
}

function isAuthed(): boolean {
  return Boolean(storage.getAuthToken());
}

type UseBoundClientStore<T> = {
  (): T;
  <U>(selector: (state: T) => U): U;
} & StoreApi<T>;

let announceTimer: ReturnType<typeof setTimeout> | null = null;

function makeTask(partial: Partial<Task> & { title: string }): Task {
  return {
    id: partial.id || uid(),
    title: partial.title,
    list: partial.list ?? "inbox",
    section: partial.section ?? null,
    date: partial.date ?? null,
    endDate: partial.endDate ?? null,
    time: partial.time ?? null,
    dur: partial.dur ?? 60,
    pri: partial.pri ?? 0,
    tags: partial.tags ?? [],
    notes: partial.notes ?? "",
    items: partial.items ?? [],
    done: partial.done ?? false,
    doneAt: partial.doneAt ?? null,
    linkedEventId: partial.linkedEventId ?? null,
    created: partial.created ?? todayISO(),
    order: partial.order ?? Date.now(),
    updatedAt: new Date().toISOString(),
  };
}

const plannerStoreApi = createStore<PlannerStoreState>((set, get) => {
  const captureUndo = (label: string) => {
    const { lists, tasks, habits, undoStack } = get();
    const snap: PlannerUndoSnapshot = {
      lists: structuredClone(lists),
      tasks: structuredClone(tasks),
      habits: structuredClone(habits),
      label,
    };
    set({ undoStack: [...undoStack.slice(-9), snap] });
  };

  return {
    initialized: false,
    lists: [],
    tasks: [],
    habits: [],
    theme: storage.getTheme(),
    ui: createInitialUI(),
    taskDraft: null,
    calendarFocusRequest: 0,
    mobileDrawerOpen: false,
    dialog: null,
    srMessage: "",
    activeDragTaskId: null,
    undoStack: [],

    hydrateFromSnapshot: (payload) => {
      const lists = Array.isArray(payload.plannerLists) ? payload.plannerLists : [];
      const tasks = Array.isArray(payload.plannerTasks)
        ? payload.plannerTasks.map((t) => ({ ...t, endDate: t.endDate ?? null }))
        : [];
      const habits = Array.isArray(payload.plannerHabits) ? payload.plannerHabits : [];
      const initialized = Boolean(payload.plannerInitialized ?? true);
      set({ initialized, lists, tasks, habits, ui: reconcileListPrefs(get().ui, lists) });
      persistPlannerCache({ initialized, lists, tasks, habits });
    },

    loadCached: async () => {
      const cached = await storage.getPlannerSnapshot();
      if (!cached) return false;
      const lists = cached.lists ?? [];
      set({
        initialized: cached.initialized,
        lists,
        ui: reconcileListPrefs(get().ui, lists),
        tasks: cached.tasks ?? [],
        habits: cached.habits ?? [],
      });
      return true;
    },

    resetStore: () => {
      if (announceTimer) {
        clearTimeout(announceTimer);
        announceTimer = null;
      }
      const theme = storage.getTheme();
      set({
        initialized: false,
        lists: [],
        tasks: [],
        habits: [],
        theme,
        ui: createInitialUI(),
        taskDraft: null,
        calendarFocusRequest: 0,
        mobileDrawerOpen: false,
        dialog: null,
        srMessage: "",
        activeDragTaskId: null,
        undoStack: [],
      });
    },

    setUI: (patch) => {
      set((state) => {
        const delta = typeof patch === "function" ? patch(state.ui) : patch;
        const nextUI: UIState = { ...state.ui, ...delta };
        persistPlannerUi(nextUI);
        return {
          ui: nextUI,
          taskDraft: state.taskDraft?.id === nextUI.sel ? state.taskDraft : null,
          // An explicit date selection can re-center a scrolled timeline even on the same day.
          calendarFocusRequest: state.calendarFocusRequest + Number(delta.calDate !== undefined),
        };
      });
    },

    setTheme: (theme) => {
      storage.setTheme(theme);
      set((state) => ({
        theme,
        ui: { ...state.ui, theme },
      }));
    },

    setMobileDrawerOpen: (mobileDrawerOpen) => set({ mobileDrawerOpen }),

    setDialog: (dialog) => set({ dialog }),

    announce: (msg) => {
      if (announceTimer) {
        clearTimeout(announceTimer);
        announceTimer = null;
      }
      if (typeof window === "undefined") {
        set({ srMessage: msg });
        return;
      }
      set({ srMessage: "" });
      announceTimer = setTimeout(() => {
        announceTimer = null;
        set({ srMessage: msg });
      }, 120);
    },

    setActiveDragTaskId: (activeDragTaskId) => set({ activeDragTaskId }),

    listOf: (id) => {
      if (id === "inbox") return INBOX_LIST;
      return get().lists.find((l) => l.id === id) ?? INBOX_LIST;
    },

    taskOf: (id) => {
      if (!id) return null;
      const { taskDraft, tasks } = get();
      if (taskDraft?.id === id) return taskDraft;
      return tasks.find((t) => t.id === id) ?? null;
    },

    habitOf: (id) => {
      if (!id) return null;
      return get().habits.find((h) => h.id === id) ?? null;
    },

    startTask: (defaults) => {
      const taskDraft = makeTask({ ...defaults, title: "" });
      set(({ ui }) => ({ taskDraft, ui: { ...ui, sel: taskDraft.id } }));
    },

    startCalendarTask: () => {
      const { ui, listOf, startTask } = get();
      const timeline = ui.calView === "timeline";
      startTask({
        date: ui.calDate,
        endDate: timeline ? addDaysISO(ui.calDate, 1) : null,
        list: timeline ? listOf(ui.tlScope).id : "inbox",
      });
    },

    createTask: (partial) => {
      const task = makeTask(partial);
      const nextTasks = [...get().tasks, task];
      set({ tasks: nextTasks });
      persistPlannerCache({ ...get(), tasks: nextTasks });
      if (isAuthed()) {
        void apiRepository.upsertPlannerTask(task);
      }
      return task;
    },

    addTaskFromQuick: (raw, ctx = {}) => {
      const parsed = parseQuick(raw, ctx);
      if (!parsed.title) return null;
      const created = get().createTask({
        title: parsed.title,
        list: parsed.list,
        section: parsed.section,
        date: parsed.date,
        endDate: parsed.endDate,
        time: parsed.time,
        pri: parsed.pri,
        tags: parsed.tags,
      });
      get().announce(
        `已添加「${created.title}」${
          parsed.date ? "，" + dateText(parsed.date, parsed.endDate, parsed.time, 60) : ""
        }`
      );
      return created;
    },

    updateTask: (id, patch, options) => {
      const { taskOf, taskDraft, tasks } = get();
      const existing = taskOf(id);
      if (!existing) return;
      const next = { ...existing, ...patch, updatedAt: new Date().toISOString() };
      if (!next.date) {
        next.endDate = null;
        next.time = null;
      } else if (next.endDate && next.endDate <= next.date) {
        next.endDate = null;
      }

      // Scheduling and priority can be set before typing. Keep an empty draft
      // out of the cache, cloud sync and undo history until it has content.
      const isDraft = taskDraft?.id === id;
      if (isDraft && !next.title.trim() && !next.notes.trim() && !next.items.length && !next.tags.length) {
        set({ taskDraft: next });
        return;
      }
      if (options?.withUndo) captureUndo(`更新「${existing.title}」`);
      const nextTasks = isDraft
        ? [...tasks, next]
        : tasks.map((task) => (task.id === id ? next : task));
      set({ tasks: nextTasks, taskDraft: isDraft ? null : taskDraft });
      persistPlannerCache(get());
      if (isAuthed()) void apiRepository.upsertPlannerTask(next);
      if (options?.toastMsg) {
        get().announce(options.toastMsg);
        toast({
          message: options.toastMsg,
          onUndo: options.withUndo ? () => void get().undoLast() : undefined,
        });
      }
    },

    toggleTask: (id) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target) return;
      const nextDone = !target.done;
      if (nextDone) {
        captureUndo(`完成「${target.title}」`);
      }
      let updatedTask: Task | null = null;
      const nextTasks = get().tasks.map((t) => {
        if (t.id !== id) return t;
        updatedTask = {
          ...t,
          done: nextDone,
          doneAt: nextDone ? todayISO() : null,
          updatedAt: new Date().toISOString(),
        };
        return updatedTask;
      });
      set({ tasks: nextTasks });
      persistPlannerCache({ ...get(), tasks: nextTasks });
      if (updatedTask && isAuthed()) {
        void apiRepository.upsertPlannerTask(updatedTask);
      }
      if (nextDone) {
        const msg = `完成了「${target.title}」`;
        get().announce(msg);
        toast({
          message: msg,
          onUndo: () => void get().undoLast(),
        });
      } else {
        get().announce(`「${target.title}」改回未完成`);
      }
    },

    deleteTask: (id) => {
      if (get().taskDraft?.id === id) {
        get().setUI({ sel: null });
        return;
      }
      const target = get().tasks.find((t) => t.id === id);
      if (!target) return;
      captureUndo(`删除「${target.title}」`);
      const nextTasks = get().tasks.filter((t) => t.id !== id);
      set((state) => ({
        tasks: nextTasks,
        ui: state.ui.sel === id ? { ...state.ui, sel: null } : state.ui,
      }));
      persistPlannerCache({ ...get(), tasks: nextTasks });
      if (isAuthed()) {
        void apiRepository.deletePlannerTask(id);
      }
      const msg = `删除了「${target.title || "未命名任务"}」`;
      get().announce(msg);
      toast({
        message: msg,
        onUndo: () => void get().undoLast(),
      });
    },

    duplicateTask: (id) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target) return null;
      const copy: Task = {
        ...structuredClone(target),
        id: uid(),
        done: false,
        doneAt: null,
        created: todayISO(),
        order: Date.now(),
        items: target.items.map((it) => ({ ...it, id: uid() })),
        updatedAt: new Date().toISOString(),
      };
      const nextTasks = [...get().tasks, copy];
      set((state) => ({
        tasks: nextTasks,
        ui: { ...state.ui, sel: copy.id },
      }));
      persistPlannerCache({ ...get(), tasks: nextTasks });
      if (isAuthed()) {
        void apiRepository.upsertPlannerTask(copy);
      }
      toast("已复制一份");
      return copy;
    },

    moveLateToToday: () => {
      const td = todayISO();
      const lateTasks = get().tasks.filter((t) => isLate(t, td));
      if (!lateTasks.length) return 0;
      captureUndo("顺延任务挪到今天");
      const touched: Task[] = [];
      const nextTasks = get().tasks.map((t) => {
        if (!isLate(t, td)) return t;
        let next: Task;
        if (t.endDate && t.date && t.endDate > t.date) {
          const span = diffDays(t.endDate, t.date);
          next = {
            ...t,
            date: td,
            endDate: iso(addDays(parseISO(td), span)),
            updatedAt: new Date().toISOString(),
          };
        } else {
          next = {
            ...t,
            date: td,
            endDate: null,
            updatedAt: new Date().toISOString(),
          };
        }
        touched.push(next);
        return next;
      });
      set({ tasks: nextTasks });
      persistPlannerCache({ ...get(), tasks: nextTasks });
      if (isAuthed() && touched.length > 0) {
        void apiRepository.bulkPlannerTasks(touched, "merge");
      }
      const msg = `${lateTasks.length} 件顺延任务挪到了今天`;
      get().announce(msg);
      toast({
        message: msg,
        onUndo: () => void get().undoLast(),
      });
      return lateTasks.length;
    },

    addList: (name, emoji, pastel) => {
      const list: TaskList = {
        id: uid(),
        name: name.trim() || "未命名清单",
        emoji: emoji.trim() || "📝",
        pastel: PASTEL_ORDER.includes(pastel) ? pastel : "ice",
        sections: [],
        sortOrder: get().lists.length,
        updatedAt: new Date().toISOString(),
      };
      const nextLists = [...get().lists, list];
      set((state) => {
        const nextUI: UIState = {
          ...state.ui,
          module: "tasks",
          view: `list:${list.id}`,
        };
        persistPlannerUi(nextUI);
        return { lists: nextLists, ui: nextUI };
      });
      persistPlannerCache({ ...get(), lists: nextLists });
      if (isAuthed()) {
        void apiRepository.upsertPlannerList(list);
      }
      toast(`建好了清单「${list.name}」`);
      return list;
    },

    addSection: (listId, sectionName) => {
      const clean = sectionName.trim();
      if (!clean) return;
      let updated: TaskList | null = null;
      const nextLists = get().lists.map((l) => {
        if (l.id !== listId || l.sections.includes(clean)) return l;
        updated = {
          ...l,
          sections: [...l.sections, clean],
          updatedAt: new Date().toISOString(),
        };
        return updated;
      });
      if (!updated) return;
      set({ lists: nextLists });
      persistPlannerCache({ ...get(), lists: nextLists });
      if (isAuthed()) {
        void apiRepository.upsertPlannerList(updated);
      }
    },

    deleteList: (listId) => {
      const target = get().lists.find((l) => l.id === listId);
      if (!target) return;
      captureUndo(`删除清单「${target.name}」`);
      const nextLists = get().lists.filter((l) => l.id !== listId);
      const nextTasks = get().tasks.map((t) =>
        t.list === listId ? { ...t, list: "inbox", section: null } : t
      );
      set({
        lists: nextLists,
        tasks: nextTasks,
        ui: reconcileListPrefs(get().ui, nextLists),
      });
      persistPlannerCache({ ...get(), lists: nextLists, tasks: nextTasks });
      if (isAuthed()) {
        void apiRepository.deletePlannerList(listId);
      }
      const msg = `删除了清单「${target.name}」`;
      get().announce(msg);
      toast({
        message: msg,
        onUndo: () => void get().undoLast(),
      });
    },

    addHabit: (h) => {
      const created: Habit = {
        ...h,
        id: uid(),
        log: {},
        order: get().habits.length,
        updatedAt: new Date().toISOString(),
      };
      const nextHabits = [...get().habits, created];
      set({ habits: nextHabits });
      persistPlannerCache({ ...get(), habits: nextHabits });
      if (isAuthed()) {
        void apiRepository.upsertPlannerHabit(created);
      }
      toast(`加上了习惯「${created.name}」`);
      return created;
    },

    toggleHabitCheck: (habitId, ds) => {
      let updated: Habit | null = null;
      const nextHabits = get().habits.map((h) => {
        if (h.id !== habitId) return h;
        const v = h.log[ds] || 0;
        const next = h.target === 1 ? (v ? 0 : 1) : v >= h.target ? 0 : v + 1;
        const log = { ...h.log };
        if (next > 0) log[ds] = next;
        else delete log[ds];
        updated = { ...h, log, updatedAt: new Date().toISOString() };
        return updated;
      });
      if (!updated) return;
      set({ habits: nextHabits });
      persistPlannerCache({ ...get(), habits: nextHabits });
      if (isAuthed()) {
        void apiRepository.upsertPlannerHabit(updated);
      }
    },

    toggleHabitHeatmapDay: (habitId, ds) => {
      let updated: Habit | null = null;
      const nextHabits = get().habits.map((h) => {
        if (h.id !== habitId) return h;
        const done = (h.log[ds] || 0) >= h.target;
        const log = { ...h.log };
        if (done) delete log[ds];
        else log[ds] = h.target;
        updated = { ...h, log, updatedAt: new Date().toISOString() };
        return updated;
      });
      if (!updated) return;
      set({ habits: nextHabits });
      persistPlannerCache({ ...get(), habits: nextHabits });
      if (isAuthed()) {
        void apiRepository.upsertPlannerHabit(updated);
      }
    },

    deleteHabit: (habitId) => {
      const target = get().habits.find((h) => h.id === habitId);
      if (!target) return;
      captureUndo(`删除习惯「${target.name}」`);
      const nextHabits = get().habits.filter((h) => h.id !== habitId);
      set((state) => ({
        habits: nextHabits,
        ui:
          state.ui.habitSel === habitId
            ? { ...state.ui, habitSel: null }
            : state.ui,
      }));
      persistPlannerCache({ ...get(), habits: nextHabits });
      if (isAuthed()) {
        void apiRepository.deletePlannerHabit(habitId);
      }
      const msg = `删除了习惯「${target.name}」`;
      get().announce(msg);
      toast({
        message: msg,
        onUndo: () => void get().undoLast(),
      });
    },

    undoLast: () => {
      const stack = get().undoStack;
      if (stack.length === 0) return false;
      const last = stack[stack.length - 1];
      set({
        lists: last.lists,
        ui: reconcileListPrefs(get().ui, last.lists),
        tasks: last.tasks,
        habits: last.habits,
        undoStack: stack.slice(0, -1),
      });
      persistPlannerCache({
        initialized: get().initialized,
        lists: last.lists,
        tasks: last.tasks,
        habits: last.habits,
      });
      if (isAuthed()) {
        void apiRepository.savePlannerLists(last.lists);
        void apiRepository.bulkPlannerTasks(last.tasks, "replace");
        void apiRepository.bulkPlannerHabits(last.habits, "replace");
      }
      get().announce("已撤销上一步操作");
      toast({ message: "已撤销上一步操作", tone: "success" });
      return true;
    },

    resetDemoData: async () => {
      const res = await apiRepository.resetPlannerDemo();
      if (res.ok) {
        get().hydrateFromSnapshot({
          plannerInitialized: true,
          plannerLists: res.plannerLists,
          plannerTasks: res.plannerTasks,
          plannerHabits: res.plannerHabits,
        });
        toast({ message: "已恢复日程示例数据", tone: "success" });
      }
    },
  };
});

const identitySelector = (state: PlannerStoreState) => state;

const usePlannerStoreHook = (<U = PlannerStoreState>(
  selector?: (state: PlannerStoreState) => U
): U => {
  const sel =
    selector ?? (identitySelector as unknown as (state: PlannerStoreState) => U);
  return useSyncExternalStore(
    plannerStoreApi.subscribe,
    () => sel(plannerStoreApi.getState()),
    () => sel(plannerStoreApi.getState())
  );
}) as UseBoundClientStore<PlannerStoreState>;

export const usePlannerStore: UseBoundClientStore<PlannerStoreState> =
  Object.assign(usePlannerStoreHook, plannerStoreApi);
