import { Button } from "@/components/ui/button";
import { isLate, mdLabel } from "@/lib/dates";
import { usePlannerStore } from "@/stores/plannerStore";
import type { Task } from "@/types/planner";

export function TaskIgnoreButton({ task, inDetail = false }: { task: Task; inDetail?: boolean }) {
  const setTaskIgnored = usePlannerStore((s) => s.setTaskIgnored);
  if (!task.date || task.kind === "event") return null;

  const ignored = Boolean(task.carryoverIgnored);
  const label = ignored ? (inDetail && isLate(task) ? "恢复顺延" : "恢复")
    : task.done ? "改为忽略" : "忽略";
  const hint = ignored ? "恢复这条待办"
    : task.done ? "取消完成并忽略这条待办" : "保留原日期，不再顺延";

  return (
    <Button
      type="button"
      variant={inDetail ? "outline" : "ghost"}
      size="sm"
      className={inDetail ? "touch-target" : "touch-target mr-1.5 shrink-0 px-2"}
      aria-label={inDetail ? undefined : `${label}：${task.title || "未命名任务"}，${mdLabel(task.date)}`}
      title={hint}
      onClick={() => setTaskIgnored(task.id, !ignored)}
    >
      {label}
    </Button>
  );
}
