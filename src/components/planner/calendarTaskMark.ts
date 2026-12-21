import { isLate } from "@/lib/dates";
import type { Task } from "@/types/planner";

export const ignoredHint = { id: "calendar-ignored-carryover", text: "已忽略顺延" };

export function isIgnoredCarryover(task: Task): boolean {
  return Boolean(task.carryoverIgnored) && isLate(task);
}

export function calendarTaskMark(task: Task, describedBy?: string) {
  const ignored = isIgnoredCarryover(task);
  return {
    decoration: ignored
      ? "line-through decoration-dashed decoration-2 decoration-[var(--pri-2)]"
      : task.done ? "line-through" : undefined,
    hint: ignored ? {
      title: ignoredHint.text,
      "aria-describedby": [ignoredHint.id, describedBy].filter(Boolean).join(" "),
    } : undefined,
  };
}
