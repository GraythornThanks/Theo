import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { mdLabel, spanDays, taskDatePresets, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { usePlannerStore } from "@/stores/plannerStore";
import type { Task } from "@/types/planner";

/** Separate from the title button so opening the date picker never opens details. */
export function TaskDateButton({ task, when, className }: {
  task: Task;
  when: { text: string; late: boolean };
  className?: string;
}) {
  const reschedule = usePlannerStore((s) => s.rescheduleTask);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const span = spanDays(task);
  const label = cn(
    "min-w-0 truncate rounded-[6px] px-1.5 py-1 text-[12px] font-medium tabular-nums",
    when.late ? "bg-[var(--pastel-blush)] text-destructive"
      : span > 1 ? "bg-[var(--pastel-mint)] text-foreground" : "text-muted-foreground"
  );
  if (task.done || task.anniversary) return when.text ? <span className={label}>{when.text}</span> : null;

  const apply = (day: string | null) => {
    setOpen(false);
    reschedule(task.id, day);
  };
  return (
    <Popover open={open} onOpenChange={(next) => {
      if (next) setDate(task.date ?? todayISO());
      setOpen(next);
    }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "touch-target inline-flex min-h-7 min-w-7 max-w-[45%] shrink-0 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-muted cursor-pointer",
            className
          )}
          aria-label={`${task.date ? "改期" : "安排日期"}：${task.title || "未命名任务"}${when.text ? "，" + when.text : ""}`}
          title={task.date ? "修改日期" : "安排日期"}
        >
          {when.text ? <span className={label}>{when.text}</span> : <CalendarDays className="size-4" />}
        </button>
      </PopoverTrigger>
      {open && (
        <PopoverContent align="end" collisionPadding={10} aria-label="快速改期" className="max-w-[calc(100vw-20px)] space-y-3">
          <div className="text-[13px] font-semibold">
            {task.date ? "修改日期" : "安排日期"}
            {span > 1 && <span className="ml-2 font-normal text-muted-foreground">保留 {span} 天跨度</span>}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {taskDatePresets().map(([name, day]) => (
              <Button key={name} size="sm" variant="outline" className="touch-target justify-between px-2"
                onClick={() => apply(day)}>
                {name}<span className="text-xs font-normal text-muted-foreground">{mdLabel(day)}</span>
              </Button>
            ))}
          </div>
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); apply(date); }}>
            <input type="date" required aria-label="自定义日期" value={date}
              onChange={(e) => setDate(e.target.value)}
              className="touch-target min-w-0 flex-1 h-9 rounded-[6px] border border-border bg-background px-2 text-sm" />
            <Button type="submit" size="sm" disabled={!date} className="touch-target">确定</Button>
          </form>
          {task.date && task.kind !== "event" && (
            <Button variant="ghost" size="sm" className="touch-target w-full" onClick={() => apply(null)}>
              清除日期和时间
            </Button>
          )}
        </PopoverContent>
      )}
    </Popover>
  );
}
