import type { Habit, Task, TaskList } from "@/types/planner";

export interface TaskChange {
  id: string;
  before: Partial<Task>;
  after: Partial<Task>;
  context?: Partial<Task>;
}

export type PlannerUndo =
  | { kind: "edit"; changes: TaskChange[] }
  | { kind: "deleteTask"; task: Task; index: number }
  | { kind: "deleteList"; list: TaskList; index: number; changes: TaskChange[] }
  | { kind: "deleteHabit"; habit: Habit; operationId: string };

function sameField(a: Partial<Task>, b: Partial<Task>, key: keyof Task) {
  if (a[key] === b[key]) return true;
  // A snapshot may recreate this array between saving and undoing an edit.
  const left = a.reminderDays, right = b.reminderDays;
  return key === "reminderDays" && left != null && right != null &&
    left.length === right.length && left.every((day, i) => day === right[i]);
}

// Compare the normalized records so implicit edits (e.g. clearing a time
// when removing a date) are also persisted and reversible.
export function taskChange(before: Task, after: Task): TaskChange {
  const keys = (Object.keys(after) as (keyof Task)[]).filter(
    (key) => key !== "updatedAt" && key !== "id" && !sameField(before, after, key)
  );
  const pick = (task: Task) => Object.fromEntries(keys.map((key) => [key, task[key]]));
  // An undo must not strand a new section in the wrong list or leave
  // a time without its date. Check related fields without writing them.
  const context: Partial<Task> = {};
  if (keys.includes("done") || keys.includes("date")) context.kind = after.kind ?? "todo";
  if (keys.includes("carryoverIgnored")) {
    context.kind = after.kind ?? "todo";
    context.endDate = after.endDate;
  }
  if (keys.includes("kind") || keys.includes("carryoverIgnored")) {
    context.done = after.done;
    context.date = after.date;
  }
  if (after.anniversary && (keys.includes("time") || keys.includes("reminderDays"))) {
    context.time = after.time;
    context.reminderDays = after.reminderDays;
  }
  if (keys.includes("list")) context.section = after.section;
  if (keys.includes("section")) context.list = after.list;
  if (keys.includes("date") && !before.date) {
    context.endDate = after.endDate;
    context.time = after.time;
  }
  return { id: before.id, before: pick(before), after: pick(after), context };
}

export function matchesFields(task: Task, fields: Partial<Task>): boolean {
  return (Object.keys(fields) as (keyof Task)[]).every((key) => sameField(task, fields, key));
}

export function restoreAt<T>(items: T[], item: T, index: number): T[] {
  const next = items.slice();
  next.splice(index, 0, item);
  return next;
}
