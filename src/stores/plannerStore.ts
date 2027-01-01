import { useSyncExternalStore } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import { annualReminderDays } from "@/lib/anniversaries";
import type { Appearance } from "@/lib/appearance";
import { apiRepository } from "@/adapters/apiRepository";
import { storage, type PlannerUiPrefs } from "@/adapters/storage";
import {
  addDays,
  addDaysISO,
  calendarMonthDate,
  dateText,
  diffDays,
  effectiveEndDate,
  isLate,
  isValidDay,
  iso,
  parseISO,
  parseQuick,
  shouldCarryOver,
  spanDays,
  startOfWeek,
  todayISO,
  uid,
  weekendRange,
  type QuickContext,
  type ParsedQuick,
} from "@/lib/dates";
import {
  INBOX_LIST,
  isOpenTodo,
  MAX_HABIT_COUNT,
  PASTEL_ORDER,
  type CalendarView,
  type Habit,
  type HabitDayChange,
  type HabitSettings,
  type PastelKey,
  type PlannerSnapshotCache,
  type Task,
  type TaskKind,
  type TaskList,
  type ThemeMode,
  type UIState,
} from "@/types/planner";
import type { SpaceSnapshotPayload } from "@/types/kitchen";
import { toast } from "./toastStore";
import { matchesFields, restoreAt, taskChange, type PlannerUndo, type TaskChange } from "./plannerUndo";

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

// Both views include overdue tasks, so only the upper bound on the start date matters.
export function countScheduledTodos(tasks: Task[], through: string): number {
  return tasks.filter((t) => isOpenTodo(t) && !t.carryoverIgnored && t.date && t.date <= through).length;
}

export function countOpenToday(tasks: Task[]): number {
  return countScheduledTodos(tasks, todayISO());
}

export function computeAllTags(tasks: Task[]): string[] {
  const set = new Set<string>();
  for (const t of tasks) {
    for (const g of t.tags) set.add(g);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "zh"));
}

const CALENDAR_DAYS = { week: 7, days3: 3, timeline: 7, agenda: 14 };

export function shiftCalendarDate(calDate: string, calView: CalendarView, dir: -1 | 1): string {
  if (calView !== "month") return addDaysISO(calDate, dir * CALENDAR_DAYS[calView]);
  const anchor = parseISO(calDate);
  return calendarMonthDate(anchor, anchor.getFullYear(), anchor.getMonth() + dir);
}

export function computeVisibleCalRange(calDate: string, calView: CalendarView): [string, string] {
  const d = parseISO(calDate);
  if (calView === "month") {
    return [
      iso(new Date(d.getFullYear(), d.getMonth(), 1)),
      iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
    ];
  }
  const start = calView === "week" || calView === "timeline" ? startOfWeek(d) : d;
  return [iso(start), iso(addDays(start, CALENDAR_DAYS[calView] - 1))];
}

export type CalendarEntryMode = TaskKind;
export interface CalendarEntryDialogState {
  kind: "calendar-entry";
  date: string;
  time?: string | null;
  mode?: CalendarEntryMode;
  quick?: ParsedQuick;
  onAdded?: () => void;
}

export function defaultCalendarEntryMode(date: string, today = todayISO()): CalendarEntryMode {
  return date < today ? "event" : "todo";
}

/** Keep the parsed duration when moving the start until the user edits the end. */
export function quickEntryEndDate(date: string, quick?: ParsedQuick): string | null {
  if (!date || !quick?.date || !quick.endDate || quick.endDate <= quick.date) return null;
  return addDaysISO(date, diffDays(quick.endDate, quick.date));
}

export type PlannerDialogKey = null | "list" | "habit" | "confirm-reset"
  | CalendarEntryDialogState
  | { kind: "anniversaries"; date: string; editId?: string; draft?: Pick<Task, "title" | "notes" | "time"> }
  | { kind: "habit-edit"; id: string }
  | { kind: "habit-count"; id: string; day: string };

export interface PlannerStoreState {
  initialized: boolean;
  lists: TaskList[];
  tasks: Task[];
  habits: Habit[];
  theme: ThemeMode;
  appearance: Appearance;
  ui: UIState;
  taskDraft: Task | null;
  calendarFocusRequest: number;
  mobileDrawerOpen: boolean;
  dialog: PlannerDialogKey;
  srMessage: string;
  activeDragTaskId: string | null;
  undoStack: PlannerUndo[];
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
  setAppearance: (appearance: Appearance) => void;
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
  openTask: (id: string) => void;
  addCalendarEntry: (entry: {
    title: string;
    date: string;
    endDate?: string | null;
    time?: string | null;
    notes?: string;
    mode: CalendarEntryMode;
    quick?: ParsedQuick;
  }) => Task | null;
  createTask: (partial: Partial<Task> & { title: string }) => Task;
  addTaskFromQuick: (raw: string, ctx?: QuickContext) => Task | null;
  updateTask: (
    id: string,
    patch: Partial<Task>,
    options?: { toastMsg?: string; withUndo?: boolean }
  ) => (() => boolean) | undefined;
  toggleTask: (id: string) => void;
  rescheduleTask: (id: string, date: string | null) => void;
  deleteTask: (id: string) => void;
  duplicateTask: (id: string) => Task | null;
  setCarryoverIgnored: (ids: string[], ignored: boolean) => void;
  setTaskIgnored: (id: string, ignored: boolean) => void;
  moveLateToToday: () => number;
  // List actions
  addList: (name: string, emoji: string, pastel: PastelKey) => TaskList;
  addSection: (listId: string, sectionName: string) => void;
  deleteList: (listId: string) => void;
  // Habit actions
  addHabit: (habit: Omit<Habit, "id" | "log">) => Habit;
  updateHabit: (original: Habit, values: HabitSettings) => boolean;
  toggleHabitCheck: (habitId: string, ds: string) => void;
  toggleHabitHeatmapDay: (habitId: string, ds: string) => void;
  setHabitCount: (id: string, day: string, count: number, expectedCount: number) => boolean;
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

function annualFields(task: Partial<Task>) {
  if (task.kind !== "event" || !task.anniversary) return {};
  const reminderDays = annualReminderDays(task);
  return {
    anniversary: task.anniversary,
    anniversaryKind: task.anniversaryKind ?? "anniversary",
    reminderDays,
    time: reminderDays.length ? task.time ?? null : null,
    endDate: null,
  };
}

function hydrateTask(task: Task): Task {
  return { ...task, kind: task.kind ?? "todo", endDate: task.endDate ?? null, ...annualFields(task) };
}

function makeTask(partial: Partial<Task> & { title: string }): Task {
  const isEvent = partial.kind === "event";
  return {
    id: partial.id || uid(),
    kind: isEvent ? "event" : "todo",
    title: partial.title,
    list: partial.list ?? "inbox",
    section: partial.section ?? null,
    date: partial.date ?? (isEvent ? todayISO() : null),
    endDate: partial.endDate ?? null,
    time: partial.time ?? null,
    ...annualFields(partial),
    dur: partial.dur ?? 60,
    pri: partial.pri ?? 0,
    tags: partial.tags ?? [],
    notes: partial.notes ?? "",
    items: partial.items ?? [],
    done: isEvent ? false : partial.done ?? false,
    doneAt: isEvent ? null : partial.doneAt ?? null,
    linkedEventId: partial.linkedEventId ?? null,
    created: partial.created ?? todayISO(),
    order: partial.order ?? Date.now(),
    updatedAt: new Date().toISOString(),
  };
}

const plannerStoreApi = createStore<PlannerStoreState>((set, get) => {
  const undo = (action: PlannerUndo | undefined): boolean => {
    const state = get();
    if (!action || !state.undoStack.includes(action)) return false;
    const undoStack = state.undoStack.filter((item) => item !== action);
    let { lists, tasks, habits } = state;
    const sync = isAuthed();
    const now = new Date().toISOString();
    let skipped = false;

    if (action.kind === "deleteTask" && !tasks.some((t) => t.id === action.task.id)) {
      const restored = { ...action.task, updatedAt: now };
      if (restored.list !== "inbox" && !lists.some((l) => l.id === restored.list)) {
        restored.list = "inbox";
        restored.section = null;
      }
      tasks = restoreAt(tasks, restored, action.index);
      if (sync) void apiRepository.upsertPlannerTask(restored);
    }
    if (action.kind === "deleteHabit" && !habits.some((h) => h.id === action.habit.id)) {
      habits = [...habits, action.habit].sort((a, b) =>
        (a.order ?? 0) - (b.order ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      );
      if (sync) void apiRepository.createPlannerHabit(action.habit, action.operationId);
    }
    if (action.kind === "deleteList" && !lists.some((l) => l.id === action.list.id)) {
      lists = restoreAt(lists, action.list, action.index);
      if (sync) void apiRepository.upsertPlannerList(action.list);
    }
    if (action.kind === "edit" || action.kind === "deleteList") {
      const changes = new Map(action.changes.map((change) => [change.id, change]));
      let applied = 0;
      const updated = tasks.map((task) => {
        const change = changes.get(task.id);
        if (!change) return task;
        const { before, after, context } = change;
        const expected = { ...context, ...after };
        if (!matchesFields(task, expected)) return task;
        if (before.list && before.list !== "inbox" && !lists.some((l) => l.id === before.list)) return task;
        if (sync) void apiRepository.patchPlannerTask(task.id, before, expected);
        applied++;
        return { ...task, ...before, updatedAt: now };
      });
      if (applied) tasks = updated;
      skipped = applied !== changes.size;
    }

    const changed = lists !== state.lists || tasks !== state.tasks || habits !== state.habits;
    set({ lists, tasks, habits, undoStack });
    if (changed) persistPlannerCache(get());
    const message = !changed ? "内容已变更，无法撤销" : skipped ? "已撤销，跳过了有新变更的任务" : "已撤销";
    get().announce(message);
    // An optimistic edit can still conflict. The restored row gives immediate
    // feedback; reserve the toast for conflicts or an operation without a guard.
    if (!changed || skipped || !sync || action.kind === "deleteTask" || action.kind === "deleteHabit") {
      toast({ message, tone: changed ? "success" : "error" });
    }
    return changed;
  };

  const captureUndo = (action: PlannerUndo) => {
    set(({ undoStack }) => ({ undoStack: [...undoStack.slice(-9), action] }));
    // Bind each notification to its own operation, even when multiple are visible.
    return () => undo(action);
  };

  const editSchedules = (edit:
    | { action: "move" }
    | { action: "ignore" | "restore"; ids: string[] }
    | { action: "ignore" | "restore"; id: string }
  ) => {
    const { action } = edit;
    const today = todayISO();
    const selected = "ids" in edit ? new Set(edit.ids) : null;
    const edits: { change: TaskChange; expected: Partial<Task> }[] = [];
    const updatedAt = new Date().toISOString();
    const tasks = get().tasks.map((task) => {
      // Bulk actions stay limited to overdue work. Only a direct choice can replace completion.
      if ("id" in edit && (task.id !== edit.id || !task.date || task.kind === "event")) return task;
      if (selected && (!selected.has(task.id) || !isLate(task, today))) return task;
      if (action === "move" && !shouldCarryOver(task, today)) return task;
      if (action === "ignore" && task.carryoverIgnored) return task;
      if (action === "restore" && !task.carryoverIgnored) return task;
      // Old snapshots omit the flag. Undo must explicitly restore false.
      const { kind = "todo", done, doneAt, date, endDate, carryoverIgnored = false } = task;
      const before = { ...task, carryoverIgnored };
      const span = spanDays(task);
      const patch = action === "move"
        ? { date: today, endDate: span > 1 ? addDaysISO(today, span - 1) : null }
        : { carryoverIgnored: action === "ignore", done: false, doneAt: null };
      const next = { ...before, ...patch, updatedAt };
      edits.push({
        change: taskChange(before, next),
        expected: { kind, done, doneAt, date, endDate, carryoverIgnored },
      });
      return next;
    });
    if (!edits.length) return 0;
    set({ tasks });
    persistPlannerCache(get());
    if (isAuthed()) {
      for (const { change, expected } of edits) {
        void apiRepository.patchPlannerTask(change.id, change.after, expected);
      }
    }
    const message = action === "move" ? `${edits.length} 件顺延任务挪到了今天`
      : "id" in edit ? (action === "ignore" ? "已忽略待办，保留原日期" : "已恢复待办")
      : action === "ignore" ? `已忽略 ${edits.length} 件顺延待办，保留原日期` : "已恢复顺延";
    get().announce(message);
    toast({ message, onUndo: captureUndo({ kind: "edit", changes: edits.map((edit) => edit.change) }) });
    return edits.length;
  };

  const saveHabitDay = (habit: Habit, change: HabitDayChange, count: number) => {
    const { day, action } = change;
    const log = { ...habit.log };
    const beforeFill = { ...habit.beforeFill };
    if ((action === "fill" || action === "set") && count === habit.target && log[day] && log[day] < count) {
      beforeFill[day] = log[day];
    } else delete beforeFill[day];
    if (count) log[day] = count;
    else delete log[day];
    const updated = { ...habit, log, beforeFill, updatedAt: new Date().toISOString() };
    set({ habits: get().habits.map((h) => h.id === habit.id ? updated : h) });
    persistPlannerCache(get());
    if (isAuthed()) void apiRepository.patchPlannerHabit(habit.id, change);
  };

  const changeHabitDay = (id: string, day: string, heatmap: boolean) => {
    const habit = get().habitOf(id);
    if (!habit || !isValidDay(day) || day > todayISO()) return;
    const count = habit.log[day] ?? 0;
    const done = count >= habit.target;
    if (!heatmap && done && habit.target > 1) return;
    // Send the user's intent, never a toggle that could invert a newer value.
    const action: HabitDayChange["action"] = heatmap
      ? (done ? "undoFill" : "fill")
      : (done ? "clear" : "increment");
    const next = heatmap
      ? (done ? habit.beforeFill?.[day] ?? 0 : habit.target)
      : (done ? 0 : count + 1);
    saveHabitDay(habit, { day, action, operationId: uid() }, next);
  };

  return {
    initialized: false,
    lists: [],
    tasks: [],
    habits: [],
    theme: storage.getTheme(),
    appearance: storage.getAppearance(),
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
        ? payload.plannerTasks.map(hydrateTask)
        : [];
      const habits = Array.isArray(payload.plannerHabits)
        ? payload.plannerHabits.map((h, index) => h.order == null ? { ...h, order: index } : h)
        : [];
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
        tasks: (cached.tasks ?? []).map(hydrateTask),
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
        appearance: storage.getAppearance(),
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
        if (delta.habitDate) nextUI.hmMonth = delta.habitDate.slice(0, 7);
        persistPlannerUi(nextUI);
        return {
          ui: nextUI,
          taskDraft: state.taskDraft?.id === nextUI.sel ? state.taskDraft : null,
          // An explicit date selection can re-center a scrolled timeline even on the same day.
          calendarFocusRequest: state.calendarFocusRequest + Number(delta.calDate !== undefined),
        };
      });
    },

    setAppearance: (appearance) => {
      storage.setAppearance(appearance);
      set({ appearance });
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

    openTask: (id) => {
      const task = get().taskOf(id);
      if (task?.anniversary && task.date) {
        get().setDialog({ kind: "anniversaries", date: task.date, editId: id });
      } else {
        get().setUI({ sel: id });
      }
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

    addCalendarEntry: ({ title, date, time = null, notes = "", mode, quick, endDate = quickEntryEndDate(date, quick) }) => {
      if (
        !title.trim() ||
        !isValidDay(date) ||
        (endDate && (!isValidDay(endDate) || endDate < date)) ||
        (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
      ) return null;

      const { ui, listOf, createTask, setUI } = get();
      const timeline = !quick && ui.calView === "timeline";
      const entry = createTask({
        kind: mode,
        title: title.trim(),
        notes: notes.trim(),
        list: quick?.list ?? (timeline ? listOf(ui.tlScope).id : "inbox"),
        section: quick?.section,
        tags: quick?.tags,
        pri: quick?.pri,
        date,
        endDate: endDate && endDate > date ? endDate : null,
        time,
      });
      if (quick) return entry;
      // Keep the current time grid in place when adding to its second or third day.
      const [start, end] = computeVisibleCalRange(ui.calDate, ui.calView);
      const focusDay = ui.calView === "month" || timeline || date < start || date > end;
      setUI({
        sel: null,
        ...(focusDay && { calDate: date }),
        ...(timeline && { tlOnlyMulti: false }),
      });
      return entry;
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
      if (next.kind === "event") {
        if (!next.date || !isValidDay(next.date)) return;
        next.done = false;
        next.doneAt = null;
        if (next.anniversary) {
          if (patch.time && !existing.time && patch.reminderDays === undefined) next.reminderDays = [0];
          Object.assign(next, annualFields(next));
        }
      } else if (next.anniversary) {
        next.anniversary = null;
      }
      if (existing.anniversary && !next.anniversary) {
        next.anniversaryKind = null;
        next.reminderDays = null;
      }
      if (!next.date) {
        next.endDate = null;
        next.time = null;
      } else if (next.endDate && next.endDate <= next.date) {
        next.endDate = null;
      }
      if (existing.carryoverIgnored &&
          (!isOpenTodo(next) || next.date !== existing.date || next.endDate !== existing.endDate)) {
        next.carryoverIgnored = false;
      }

      // Scheduling and priority can be set before typing. Keep an empty draft
      // out of the cache, cloud sync and undo history until it has content.
      const isDraft = taskDraft?.id === id;
      if (isDraft && !next.title.trim() && !next.notes.trim() && !next.items.length && !next.tags.length) {
        set({ taskDraft: next });
        return;
      }
      const change = taskChange(existing, next);
      if (!isDraft && !Object.keys(change.after).length) return;
      const onUndo = options?.withUndo && !isDraft
        ? captureUndo({ kind: "edit", changes: [change] })
        : undefined;
      const nextTasks = isDraft
        ? [...tasks, next]
        : tasks.map((task) => (task.id === id ? next : task));
      set({ tasks: nextTasks, taskDraft: isDraft ? null : taskDraft });
      persistPlannerCache(get());
      if (isAuthed()) {
        if (isDraft) void apiRepository.upsertPlannerTask(next);
        // Guard just the edited fields, so changes to unrelated fields still merge.
        else void apiRepository.patchPlannerTask(id, change.after, undefined, change.before);
      }
      if (options?.toastMsg) {
        get().announce(options.toastMsg);
        toast({
          message: options.toastMsg,
          onUndo,
        });
      }
      return onUndo;
    },

    rescheduleTask: (id, date) => {
      const task = get().taskOf(id);
      if (!task || task.anniversary || task.done || task.date === date || (date !== null && !isValidDay(date)) ||
          (task.kind === "event" && date === null)) return;
      const span = spanDays(task);
      const endDate = date && span > 1 ? addDaysISO(date, span - 1) : null;
      if (endDate && !isValidDay(endDate)) return;
      get().updateTask(id, { date, endDate }, {
        withUndo: true,
        toastMsg: date ? `已改到 ${dateText(date, endDate, task.time, task.dur)}` : "已清除日期和时间",
      });
    },

    toggleTask: (id) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target || target.kind === "event") return;
      const done = !target.done;
      get().updateTask(
        id,
        { done, doneAt: done ? todayISO() : null },
        done ? { toastMsg: `完成了「${target.title}」`, withUndo: true } : undefined
      );
      if (!done) get().announce(`「${target.title}」改回未完成`);
    },

    deleteTask: (id) => {
      if (get().taskDraft?.id === id) {
        get().setUI({ sel: null });
        return;
      }
      const target = get().tasks.find((t) => t.id === id);
      if (!target) return;
      const onUndo = captureUndo({ kind: "deleteTask", task: target, index: get().tasks.indexOf(target) });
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
        onUndo,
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
        carryoverIgnored: false,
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

    setCarryoverIgnored: (ids, ignored) => {
      editSchedules({ action: ignored ? "ignore" : "restore", ids });
    },

    setTaskIgnored: (id, ignored) => {
      editSchedules({ action: ignored ? "ignore" : "restore", id });
    },

    moveLateToToday: () => editSchedules({ action: "move" }),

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
      const nextLists = get().lists.filter((l) => l.id !== listId);
      const changes: TaskChange[] = [];
      const nextTasks = get().tasks.map((task) => {
        if (task.list !== listId) return task;
        const after = { list: "inbox", section: null };
        changes.push({ id: task.id, before: { list: listId, section: task.section }, after });
        return { ...task, ...after };
      });
      const onUndo = captureUndo({
        kind: "deleteList", list: target, index: get().lists.indexOf(target), changes,
      });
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
        onUndo,
      });
    },

    addHabit: (h) => {
      const created: Habit = {
        ...h,
        id: uid(),
        log: {},
        order: get().habits.reduce((next, item) => Math.max(next, (item.order ?? 0) + 1), 0),
        updatedAt: new Date().toISOString(),
      };
      const nextHabits = [...get().habits, created];
      set({ habits: nextHabits });
      persistPlannerCache({ ...get(), habits: nextHabits });
      if (isAuthed()) {
        void apiRepository.createPlannerHabit(created);
      }
      toast(`加上了习惯「${created.name}」`);
      return created;
    },

    updateHabit: (original, values) => {
      const habit = get().habitOf(original.id);
      if (!habit || !values.name.trim() || !Number.isInteger(values.target) ||
          values.target < 1 || (values.target > 20 && values.target !== original.target)) return false;
      const fields = (["name", "emoji", "pastel", "target", "unit", "note"] as const)
        .filter((key) => values[key] !== original[key]);
      if (!fields.length) return true;
      if (fields.some((key) => habit[key] !== original[key])) {
        toast("习惯设置已在其他设备修改，请重新打开编辑。", "error");
        return false;
      }
      // Only send fields the user touched. A check-in on another device must survive.
      const pick = (source: HabitSettings) => Object.fromEntries(fields.map((key) => [key, source[key]]));
      const changes = pick(values);
      const updated = {
        ...habit, ...changes, updatedAt: new Date().toISOString(),
        ...(fields.includes("target") && { beforeFill: {} }),
      };
      set({ habits: get().habits.map((h) => h.id === habit.id ? updated : h) });
      persistPlannerCache(get());
      if (isAuthed()) {
        void apiRepository.patchPlannerHabit(habit.id, {
          action: "edit", operationId: uid(), ...changes, ifCurrent: pick(original),
        });
      }
      toast(`已更新习惯「${updated.name}」`, "success");
      return true;
    },

    toggleHabitCheck: (habitId, ds) => changeHabitDay(habitId, ds, false),
    toggleHabitHeatmapDay: (habitId, ds) => changeHabitDay(habitId, ds, true),
    setHabitCount: (id, day, count, expectedCount) => {
      const habit = get().habitOf(id);
      if (!habit || habit.target <= 1 || !isValidDay(day) || day > todayISO() ||
          !Number.isInteger(count) || count < 0 || count > MAX_HABIT_COUNT ||
          (habit.log[day] ?? 0) !== expectedCount) return false;
      if (count !== expectedCount) {
        saveHabitDay(habit, { day, action: "set", count, expectedCount, operationId: uid() }, count);
      }
      return true;
    },

    deleteHabit: (habitId) => {
      const target = get().habits.find((h) => h.id === habitId);
      if (!target) return;
      const operationId = uid();
      const onUndo = captureUndo({ kind: "deleteHabit", habit: target, operationId });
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
        void apiRepository.deletePlannerHabit(habitId, operationId);
      }
      const msg = `删除了习惯「${target.name}」`;
      get().announce(msg);
      toast({
        message: msg,
        onUndo,
      });
    },

    undoLast: () => undo(get().undoStack.at(-1)),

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

// The last queued write for this habit returns all days, including other devices' edits.
apiRepository.setHabitSyncHandler((id, current, conflict) => {
  const state = plannerStoreApi.getState();
  if (!state.habitOf(id)) return;
  const habits = current
    ? state.habits.map((h) => h.id === id ? current : h)
    : state.habits.filter((h) => h.id !== id);
  const ui = !current && state.ui.habitSel === id ? { ...state.ui, habitSel: null } : state.ui;
  plannerStoreApi.setState({ habits, ui });
  persistPlannerCache(plannerStoreApi.getState());
  if (conflict) {
    const message = current ? "习惯已在其他设备修改，已同步最新内容" : "这项习惯已在其他设备删除，未保存本次修改";
    state.announce(message);
    toast(message, "error");
  }
});

// A newer edit on another device may invalidate an optimistic undo.
// Reconcile only the rejected fields, leaving any subsequent local edits alone.
apiRepository.setTaskConflictHandler((id, current, attempted) => {
  const state = plannerStoreApi.getState();
  const target = state.tasks.find((t) => t.id === id);
  if (!target || !matchesFields(target, attempted)) return;
  const fields = Object.keys(attempted) as (keyof Task)[];
  const tasks = current
    ? state.tasks.map((t) => t.id === id
      ? { ...t, ...Object.fromEntries(fields.map((key) => [key, current[key]])) }
      : t)
    : state.tasks.filter((t) => t.id !== id);
  const ui = !current && state.ui.sel === id ? { ...state.ui, sel: null } : state.ui;
  plannerStoreApi.setState({ tasks, ui });
  persistPlannerCache(plannerStoreApi.getState());
  const message = current ? "任务已在别处变更，已保留最新内容" : "任务已在别处删除，无法撤销";
  state.announce(message);
  toast(message, "error");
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
