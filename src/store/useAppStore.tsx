import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  INBOX_LIST,
  PASTEL_ORDER,
  type AppData,
  type Habit,
  type PastelKey,
  type Task,
  type TaskList,
  type ThemeMode,
  type UIState,
} from "@/types/domain";
import { createSeedData, defaultUI } from "@/data/seed";
import {
  addDays,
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

const STORAGE_KEY = "theo.planner.v1";
const LEGACY_STORAGE_KEY = "rike.shadcn.v1";
const THEME_KEY = "theo.theme";
const LEGACY_THEME_KEY = "rike.theme";

export interface ToastItem {
  id: string;
  message: string;
  onUndo?: () => void;
}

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

function loadInitialData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed && parsed.v === 1 && Array.isArray(parsed.tasks)) {
        const td = todayISO();
        const savedTheme =
          (localStorage.getItem(THEME_KEY) as ThemeMode | null) ||
          (localStorage.getItem(LEGACY_THEME_KEY) as ThemeMode | null) ||
          parsed.ui?.theme ||
          "system";
        return {
          ...parsed,
          tasks: parsed.tasks.map((t) => ({
            ...t,
            endDate: t.endDate ?? null,
          })),
          ui: {
            ...defaultUI(),
            ...parsed.ui,
            calDate: td,
            habitDate: td,
            hmMonth: td.slice(0, 7),
            sel: null,
            habitSel: null,
            search: "",
            view: parsed.ui?.view === "search" ? parsed.ui.prevView || "today" : parsed.ui?.view || "today",
            theme: savedTheme,
          },
        };
      }
    }
  } catch {
    // Fallback to seed data
  }
  const seeded = createSeedData();
  try {
    const savedTheme =
      (localStorage.getItem(THEME_KEY) as ThemeMode | null) ||
      (localStorage.getItem(LEGACY_THEME_KEY) as ThemeMode | null);
    if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") {
      seeded.ui.theme = savedTheme;
    }
  } catch {
    // ignore
  }
  return seeded;
}

interface DataSnapshot {
  tasks: Task[];
  lists: TaskList[];
  habits: Habit[];
}

export interface AppStoreContextValue {
  data: AppData;
  toasts: ToastItem[];
  srMessage: string;
  mobileDrawerOpen: boolean;
  setMobileDrawerOpen: (open: boolean) => void;
  dialog: null | "list" | "habit" | "settings" | "confirm-reset";
  setDialog: (d: null | "list" | "habit" | "settings" | "confirm-reset") => void;
  // Dragging state for cross-pane HTML5/Pointer coordination
  draggingTaskId: string | null;
  setDraggingTaskId: (id: string | null) => void;
  // Lookups
  listOf: (id: string) => TaskList;
  taskOf: (id: string | null) => Task | null;
  habitOf: (id: string | null) => Habit | null;
  allTags: string[];
  visibleCalRange: [string, string];
  // Actions
  setUI: (patch: Partial<UIState> | ((prev: UIState) => Partial<UIState>)) => void;
  setTheme: (theme: ThemeMode) => void;
  openTimelineForList: (listId: string) => void;
  pushToast: (message: string, onUndo?: () => void) => void;
  dismissToast: (id: string) => void;
  announce: (msg: string) => void;
  addTaskFromQuick: (raw: string, ctx?: QuickContext) => Task | null;
  createTask: (partial: Partial<Task> & { title: string }) => Task;
  updateTask: (id: string, patch: Partial<Task>, toastMsg?: string, withUndo?: boolean) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  duplicateTask: (id: string) => void;
  moveLateToToday: () => void;
  addList: (name: string, emoji: string, pastel: PastelKey) => TaskList;
  addSection: (listId: string, sectionName: string) => void;
  toggleHabitCheck: (habitId: string, ds: string) => void;
  toggleHabitHeatmapDay: (habitId: string, ds: string) => void;
  addHabit: (h: Omit<Habit, "id" | "log">) => void;
  deleteHabit: (id: string) => void;
  resetDemoData: () => void;
}

const AppStoreContext = createContext<AppStoreContextValue | null>(null);

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => loadInitialData());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [srMessage, setSrMessage] = useState("");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [dialog, setDialog] = useState<null | "list" | "habit" | "settings" | "confirm-reset">(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota errors
    }
  }, [data]);

  // Apply theme to <html> (:root) and react to system prefers-color-scheme changes
  useEffect(() => {
    const mode = data.ui.theme;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const isDark = mode === "dark" || (mode === "system" && mq.matches);
      const root = document.documentElement;
      root.classList.toggle("dark", isDark);
      const scheme = mode === "system" ? "light dark" : mode;
      root.style.colorScheme = scheme;
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute("content", scheme);
    };
    apply();
    try {
      if (mode === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, mode);
    } catch {
      // ignore
    }
    const onChange = () => {
      if (mode === "system") apply();
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [data.ui.theme]);

  const announce = useCallback((msg: string) => {
    setSrMessage("");
    window.setTimeout(() => setSrMessage(msg), 50);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, onUndo?: () => void) => {
      const id = uid();
      setToasts((prev) => [...prev.slice(-2), { id, message, onUndo }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  const captureSnapshot = useCallback((): DataSnapshot => {
    const cur = dataRef.current;
    return structuredClone({
      tasks: cur.tasks,
      lists: cur.lists,
      habits: cur.habits,
    });
  }, []);

  const restoreSnapshot = useCallback(
    (snap: DataSnapshot) => {
      setData((prev) => ({
        ...prev,
        tasks: snap.tasks,
        lists: snap.lists,
        habits: snap.habits,
      }));
      announce("已撤销上一步操作");
    },
    [announce]
  );

  const setUI = useCallback(
    (patch: Partial<UIState> | ((prev: UIState) => Partial<UIState>)) => {
      setData((prev) => ({
        ...prev,
        ui: {
          ...prev.ui,
          ...(typeof patch === "function" ? patch(prev.ui) : patch),
        },
      }));
    },
    []
  );

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      setUI({ theme });
    },
    [setUI]
  );

  const openTimelineForList = useCallback(
    (listId: string) => {
      setUI({
        module: "calendar",
        calView: "timeline",
        tlScope: listId,
      });
    },
    [setUI]
  );

  const listOf = useCallback(
    (id: string): TaskList => {
      if (id === "inbox") return INBOX_LIST;
      return data.lists.find((l) => l.id === id) ?? INBOX_LIST;
    },
    [data.lists]
  );

  const taskOf = useCallback(
    (id: string | null): Task | null => {
      if (!id) return null;
      return data.tasks.find((t) => t.id === id) ?? null;
    },
    [data.tasks]
  );

  const habitOf = useCallback(
    (id: string | null): Habit | null => {
      if (!id) return null;
      return data.habits.find((h) => h.id === id) ?? null;
    },
    [data.habits]
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of data.tasks) {
      for (const g of t.tags) set.add(g);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "zh"));
  }, [data.tasks]);

  const visibleCalRange = useMemo<[string, string]>(() => {
    const d = parseISO(data.ui.calDate);
    const v = data.ui.calView;
    if (v === "month") {
      return [
        iso(new Date(d.getFullYear(), d.getMonth(), 1)),
        iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
      ];
    }
    if (v === "week") {
      const s = startOfWeek(d);
      return [iso(s), iso(addDays(s, 6))];
    }
    if (v === "days3") {
      return [data.ui.calDate, iso(addDays(d, 2))];
    }
    if (v === "timeline") {
      const s = startOfWeek(d);
      return [iso(s), iso(addDays(s, data.ui.tlSpan - 1))];
    }
    return [data.ui.calDate, iso(addDays(d, 13))];
  }, [data.ui.calDate, data.ui.calView, data.ui.tlSpan]);

  const createTask = useCallback((partial: Partial<Task> & { title: string }): Task => {
    const t: Task = {
      id: uid(),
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
      created: todayISO(),
      order: Date.now(),
    };
    setData((prev) => ({
      ...prev,
      tasks: [...prev.tasks, t],
    }));
    return t;
  }, []);

  const addTaskFromQuick = useCallback(
    (raw: string, ctx: QuickContext = {}): Task | null => {
      const p = parseQuick(raw, ctx);
      if (!p.title) return null;
      const t = createTask({
        title: p.title,
        list: p.list,
        section: p.section,
        date: p.date,
        endDate: p.endDate,
        time: p.time,
        pri: p.pri,
        tags: p.tags,
      });
      announce(
        `已添加「${t.title}」${
          p.date ? "，" + dateText(p.date, p.endDate, p.time, 60) : ""
        }`
      );
      return t;
    },
    [createTask, announce]
  );

  const updateTask = useCallback(
    (id: string, patch: Partial<Task>, toastMsg?: string, withUndo = false) => {
      const snap = withUndo ? captureSnapshot() : null;
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== id) return t;
          const next = { ...t, ...patch };
          // Keep endDate valid relative to date
          if (!next.date) {
            next.endDate = null;
            next.time = null;
          } else if (next.endDate && next.endDate <= next.date) {
            next.endDate = null;
          }
          return next;
        }),
      }));
      if (toastMsg) {
        pushToast(toastMsg, snap ? () => restoreSnapshot(snap) : undefined);
      }
    },
    [captureSnapshot, pushToast, restoreSnapshot]
  );

  const toggleTask = useCallback(
    (id: string) => {
      const target = dataRef.current.tasks.find((t) => t.id === id);
      if (!target) return;
      const snap = captureSnapshot();
      const nextDone = !target.done;
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === id
            ? { ...t, done: nextDone, doneAt: nextDone ? todayISO() : null }
            : t
        ),
      }));
      if (nextDone) {
        pushToast(`完成了「${target.title}」`, () => restoreSnapshot(snap));
      } else {
        announce(`「${target.title}」改回未完成`);
      }
    },
    [captureSnapshot, pushToast, restoreSnapshot, announce]
  );

  const deleteTask = useCallback(
    (id: string) => {
      const target = dataRef.current.tasks.find((t) => t.id === id);
      if (!target) return;
      const snap = captureSnapshot();
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
        ui: prev.ui.sel === id ? { ...prev.ui, sel: null } : prev.ui,
      }));
      pushToast(`删除了「${target.title}」`, () => restoreSnapshot(snap));
    },
    [captureSnapshot, pushToast, restoreSnapshot]
  );

  const duplicateTask = useCallback(
    (id: string) => {
      const target = dataRef.current.tasks.find((t) => t.id === id);
      if (!target) return;
      const copy: Task = {
        ...structuredClone(target),
        id: uid(),
        done: false,
        doneAt: null,
        created: todayISO(),
        order: Date.now(),
        items: target.items.map((it) => ({ ...it, id: uid() })),
      };
      setData((prev) => ({
        ...prev,
        tasks: [...prev.tasks, copy],
        ui: { ...prev.ui, sel: copy.id },
      }));
      pushToast("已复制一份");
    },
    [pushToast]
  );

  const moveLateToToday = useCallback(() => {
    const td = todayISO();
    const lateTasks = dataRef.current.tasks.filter((t) => isLate(t, td));
    if (!lateTasks.length) return;
    const snap = captureSnapshot();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (!isLate(t, td)) return t;
        if (t.endDate && t.date && t.endDate > t.date) {
          const span = diffDays(t.endDate, t.date);
          return { ...t, date: td, endDate: iso(addDays(parseISO(td), span)) };
        }
        return { ...t, date: td, endDate: null };
      }),
    }));
    pushToast(`${lateTasks.length} 件顺延任务挪到了今天`, () => restoreSnapshot(snap));
  }, [captureSnapshot, pushToast, restoreSnapshot]);

  const addList = useCallback(
    (name: string, emoji: string, pastel: PastelKey): TaskList => {
      const l: TaskList = {
        id: uid(),
        name: name.trim(),
        emoji: emoji.trim() || "📝",
        pastel: PASTEL_ORDER.includes(pastel) ? pastel : "ice",
        sections: [],
      };
      setData((prev) => ({
        ...prev,
        lists: [...prev.lists, l],
        ui: { ...prev.ui, module: "tasks", view: `list:${l.id}` },
      }));
      pushToast(`建好了清单「${l.name}」`);
      return l;
    },
    [pushToast]
  );

  const addSection = useCallback((listId: string, sectionName: string) => {
    const clean = sectionName.trim();
    if (!clean) return;
    setData((prev) => ({
      ...prev,
      lists: prev.lists.map((l) =>
        l.id === listId && !l.sections.includes(clean)
          ? { ...l, sections: [...l.sections, clean] }
          : l
      ),
    }));
  }, []);

  const toggleHabitCheck = useCallback(
    (habitId: string, ds: string) => {
      setData((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id !== habitId) return h;
          const v = h.log[ds] || 0;
          const next = h.target === 1 ? (v ? 0 : 1) : v >= h.target ? 0 : v + 1;
          const log = { ...h.log };
          if (next > 0) log[ds] = next;
          else delete log[ds];
          return { ...h, log };
        }),
      }));
    },
    []
  );

  const toggleHabitHeatmapDay = useCallback((habitId: string, ds: string) => {
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== habitId) return h;
        const done = (h.log[ds] || 0) >= h.target;
        const log = { ...h.log };
        if (done) delete log[ds];
        else log[ds] = h.target;
        return { ...h, log };
      }),
    }));
  }, []);

  const addHabit = useCallback(
    (h: Omit<Habit, "id" | "log">) => {
      const created: Habit = { ...h, id: uid(), log: {} };
      setData((prev) => ({
        ...prev,
        habits: [...prev.habits, created],
      }));
      pushToast(`加上了习惯「${created.name}」`);
    },
    [pushToast]
  );

  const deleteHabit = useCallback(
    (id: string) => {
      const target = dataRef.current.habits.find((h) => h.id === id);
      if (!target) return;
      const snap = captureSnapshot();
      setData((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== id),
        ui: prev.ui.habitSel === id ? { ...prev.ui, habitSel: null } : prev.ui,
      }));
      pushToast(`删除了习惯「${target.name}」`, () => restoreSnapshot(snap));
    },
    [captureSnapshot, pushToast, restoreSnapshot]
  );

  const resetDemoData = useCallback(() => {
    const curModule = dataRef.current.ui.module;
    const curTheme = dataRef.current.ui.theme;
    const fresh = createSeedData();
    fresh.ui.module = curModule;
    fresh.ui.theme = curTheme;
    setData(fresh);
    pushToast("已恢复示例数据");
  }, [pushToast]);

  const value = useMemo<AppStoreContextValue>(
    () => ({
      data,
      toasts,
      srMessage,
      mobileDrawerOpen,
      setMobileDrawerOpen,
      dialog,
      setDialog,
      draggingTaskId,
      setDraggingTaskId,
      listOf,
      taskOf,
      habitOf,
      allTags,
      visibleCalRange,
      setUI,
      setTheme,
      openTimelineForList,
      pushToast,
      dismissToast,
      announce,
      addTaskFromQuick,
      createTask,
      updateTask,
      toggleTask,
      deleteTask,
      duplicateTask,
      moveLateToToday,
      addList,
      addSection,
      toggleHabitCheck,
      toggleHabitHeatmapDay,
      addHabit,
      deleteHabit,
      resetDemoData,
    }),
    [
      data,
      toasts,
      srMessage,
      mobileDrawerOpen,
      dialog,
      draggingTaskId,
      listOf,
      taskOf,
      habitOf,
      allTags,
      visibleCalRange,
      setUI,
      setTheme,
      openTimelineForList,
      pushToast,
      dismissToast,
      announce,
      addTaskFromQuick,
      createTask,
      updateTask,
      toggleTask,
      deleteTask,
      duplicateTask,
      moveLateToToday,
      addList,
      addSection,
      toggleHabitCheck,
      toggleHabitHeatmapDay,
      addHabit,
      deleteHabit,
      resetDemoData,
    ]
  );

  return (
    <AppStoreContext.Provider value={value}>
      {children}
    </AppStoreContext.Provider>
  );
}

export function useAppStore(): AppStoreContextValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) throw new Error("useAppStore must be used inside AppStoreProvider");
  return ctx;
}

export function countOpenToday(tasks: Task[]): number {
  const td = todayISO();
  return tasks.filter((t) => !t.done && t.date && (coversDate(t, td) || isLate(t, td))).length;
}
