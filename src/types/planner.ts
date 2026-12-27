export type PastelKey = "lavender" | "cream" | "ice" | "blush" | "mint";
export type HabitColor = PastelKey | `#${string}`;

export const PASTEL_ORDER: PastelKey[] = [
  "lavender",
  "cream",
  "ice",
  "blush",
  "mint",
];

export const PASTEL_LABELS: Record<PastelKey, string> = {
  lavender: "薰衣草",
  cream: "暖奶油",
  ice: "冰川蓝",
  blush: "浅桃粉",
  mint: "薄荷青",
};

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export type TaskKind = "todo" | "event";
export type AnniversaryCalendar = "solar" | "lunar";
export type AnniversaryKind = "anniversary" | "birthday";
export const REMINDER_DAYS = [0, 1, 7] as const;
export type ReminderDay = typeof REMINDER_DAYS[number];

export interface Task {
  id: string;
  /** Snapshots and exports from before the event feature omit this field. */
  kind?: TaskKind;
  /** An annual event. The stored date is always its original civil date. */
  anniversary?: AnniversaryCalendar | null;
  anniversaryKind?: AnniversaryKind | null;
  /** Local calendar days before an annual event. Older timed events use [0]. */
  reminderDays?: ReminderDay[] | null;
  title: string;
  list: string; // 'inbox' or TaskList.id
  section: string | null;
  date: string | null; // YYYY-MM-DD start date
  endDate: string | null; // YYYY-MM-DD optional inclusive end date (>= date)
  time: string | null; // HH:mm optional intra-day time
  dur: number; // minutes when time is set
  pri: 0 | 1 | 2 | 3;
  tags: string[];
  notes: string;
  items: ChecklistItem[];
  done: boolean;
  doneAt: string | null;
  /** Hide this schedule from Today and Next 7 Days without completing it. */
  carryoverIgnored?: boolean;
  linkedEventId?: string | null;
  created: string;
  order: number;
  updatedAt?: string;
}

export function isOpenTodo(task: Pick<Task, "kind" | "done">): boolean {
  return task.kind !== "event" && !task.done;
}

export interface TaskList {
  id: string;
  name: string;
  emoji: string;
  pastel: PastelKey;
  sections: string[];
  sortOrder?: number;
  updatedAt?: string;
}

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  pastel: HabitColor;
  target: number;
  unit: string;
  note: string;
  log: Record<string, number>;
  beforeFill?: Record<string, number>;
  order?: number;
  updatedAt?: string;
}

export const MAX_HABIT_COUNT = 2_147_483_647;

export type HabitSettings = Pick<Habit, "name" | "emoji" | "pastel" | "target" | "unit" | "note">;

export type HabitEditChange = Partial<HabitSettings> & {
  action: "edit";
  operationId: string;
  ifCurrent: Partial<HabitSettings>;
};

export type HabitDayChange = {
  day: string;
  operationId: string;
} & (
  | { action: "increment" | "clear" | "fill" | "undoFill" }
  | { action: "set"; count: number; expectedCount: number }
);

export type ModuleKey = "tasks" | "calendar" | "matrix" | "habits";
export type CalendarView = "month" | "week" | "days3" | "timeline" | "agenda";
export type SortMode = "time" | "pri" | "title";
export type ThemeMode = "system" | "light" | "dark";

export interface UIState {
  module: ModuleKey;
  view: string; // 'today' | 'next7' | 'inbox' | 'done' | 'search' | 'list:<id>' | 'f:<id>' | 'tag:<name>'
  prevView: string;
  sel: string | null;
  habitSel: string | null;
  calView: CalendarView;
  calDate: string;
  tlScope: string; // 'all' or TaskList.id
  tlOnlyMulti: boolean;
  habitDate: string;
  hmMonth: string;
  collapsed: Record<string, boolean>;
  sort: SortMode;
  listMode: Record<string, "list" | "kanban">;
  search: string;
  theme: ThemeMode;
}

export interface AppData {
  v: 1;
  tasks: Task[];
  lists: TaskList[];
  habits: Habit[];
  ui: UIState;
}

export const INBOX_LIST: TaskList = {
  id: "inbox",
  name: "收集箱",
  emoji: "📥",
  pastel: "ice",
  sections: [],
};

export const PRI_LABELS: Record<0 | 1 | 2 | 3, string> = {
  3: "高优先级",
  2: "中优先级",
  1: "低优先级",
  0: "无优先级",
};

export interface PlannerSnapshotCache {
  initialized: boolean;
  lists: TaskList[];
  tasks: Task[];
  habits: Habit[];
  cachedAt: string;
}
