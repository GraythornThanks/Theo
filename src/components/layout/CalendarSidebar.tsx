import React, { useMemo } from "react";
import { ChevronLeft, ChevronRight, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import {
  WEEK_MON_FIRST,
  addDays,
  coversDate,
  iso,
  mdLabel,
  parseISO,
  startOfWeek,
  todayISO,
} from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function CalendarSidebar() {
  const {
    data,
    visibleCalRange,
    listOf,
    setUI,
    setDraggingTaskId,
  } = useAppStore();

  const curDate = parseISO(data.ui.calDate);
  const year = curDate.getFullYear();
  const month = curDate.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows = Math.ceil((((firstOfMonth.getDay() + 6) % 7) + daysInMonth) / 7);
  const gridStart = startOfWeek(firstOfMonth);
  const td = todayISO();
  const [rangeStart, rangeEnd] = visibleCalRange;

  const openTasks = useMemo(() => data.tasks.filter((t) => !t.done), [data.tasks]);

  const cells = useMemo(() => {
    return Array.from({ length: rows * 7 }, (_, i) => {
      const day = addDays(gridStart, i);
      const ds = iso(day);
      const hasTask = openTasks.some((t) => coversDate(t, ds));
      return {
        day,
        ds,
        other: day.getMonth() !== month,
        isToday: ds === td,
        inRange: ds >= rangeStart && ds <= rangeEnd,
        isCur: ds === data.ui.calDate,
        hasTask,
      };
    });
  }, [rows, gridStart, openTasks, month, td, rangeStart, rangeEnd, data.ui.calDate]);

  // Pending pool: unscheduled tasks (and today's untimed tasks when in hourly week/3-day views)
  const pending = useMemo(() => {
    const isHourly = data.ui.calView === "week" || data.ui.calView === "days3";
    return openTasks
      .filter((t) => !t.date || (isHourly && t.date === td && !t.time && !t.endDate))
      .sort((a, b) => b.pri - a.pri || a.order - b.order);
  }, [openTasks, data.ui.calView, td]);

  const shiftMonth = (dir: -1 | 1) => {
    setUI({ calDate: iso(new Date(year, month + dir, 1)) });
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-3 py-3.5 bg-background">
      {/* Mini Month Calendar Card */}
      <Card className="p-3">
        <div className="flex items-center justify-between mb-2 pl-1">
          <span className="text-[13.5px] font-semibold text-foreground tabular-nums">
            {year}年{month + 1}月
          </span>
          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="上个月"
              onClick={() => shiftMonth(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="下个月"
              onClick={() => shiftMonth(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-7 text-center mb-1">
          {WEEK_MON_FIRST.map((w) => (
            <span key={w} className="text-[11px] font-medium text-muted-foreground py-0.5">
              {w}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5 text-center">
          {cells.map((c) => (
            <button
              key={c.ds}
              type="button"
              aria-label={mdLabel(c.ds)}
              onClick={() => setUI({ calDate: c.ds })}
              className={cn(
                "relative h-7 rounded-[5px] text-[12px] tabular-nums transition-colors cursor-pointer",
                c.other ? "text-[var(--ic-tertiary)]" : "text-foreground",
                c.inRange && !c.isCur && "bg-[var(--ic-teal-soft)]/55 rounded-none first:rounded-l-[5px] last:rounded-r-[5px]",
                c.isToday && !c.isCur && "font-bold text-primary",
                c.isCur && "bg-primary text-primary-foreground font-semibold rounded-[5px]",
                !c.isCur && "hover:bg-[var(--ic-hover)]"
              )}
            >
              {c.day.getDate()}
              {c.hasTask && (
                <span
                  className={cn(
                    "absolute bottom-0.5 left-1/2 -translate-x-1/2 h-1 w-1 rounded-full",
                    c.isCur ? "bg-primary-foreground" : "bg-primary"
                  )}
                />
              )}
            </button>
          ))}
        </div>
      </Card>

      {/* Pending / Unscheduled Draggable Pool */}
      <div className="flex items-center justify-between pt-5 pb-1 px-1">
        <h2 className="text-[13px] font-semibold text-foreground">待安排</h2>
        <span className="text-[12px] text-muted-foreground tabular-nums">
          {pending.length}
        </span>
      </div>
      <p className="text-[12px] text-muted-foreground px-1 mb-2.5 leading-relaxed">
        {data.ui.calView === "timeline"
          ? "还没定日期的任务。拖到右侧泳道的任意一天即排好，可再拉边缘设跨日。"
          : "没定时间的任务。拖到右侧时间格或日期格里就排好了。"}
      </p>

      {pending.length === 0 ? (
        <div className="rounded-[8px] bg-card/70 px-3 py-5 text-center text-[12.5px] text-muted-foreground">
          所有任务都已排入日程
        </div>
      ) : (
        <ul className="space-y-1.5 pb-6">
          {pending.map((t) => {
            const list = listOf(t.list);
            const selected = data.ui.sel === t.id;
            return (
              <li
                key={t.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/task-id", t.id);
                  e.dataTransfer.effectAllowed = "move";
                  setDraggingTaskId(t.id);
                }}
                onDragEnd={() => setDraggingTaskId(null)}
                className={cn(
                  "group flex items-center gap-2 rounded-[6px] bg-card px-2.5 py-2 shadow-[var(--shadow-card)] cursor-grab active:cursor-grabbing transition-shadow",
                  selected && "ic-selected"
                )}
              >
                <span
                  className={cn(
                    "grid place-items-center h-6 w-6 rounded-[5px] border border-[var(--ic-ink)] text-[12px] shrink-0",
                    `pastel-${list.pastel}`
                  )}
                >
                  {list.emoji}
                </span>
                <button
                  type="button"
                  onClick={() => setUI({ sel: t.id })}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="truncate text-[13px] font-medium text-foreground">
                    {t.title || "未命名任务"}
                  </div>
                  <div className="text-[11.5px] text-muted-foreground truncate">
                    {t.date ? "今天（未设时刻）" : list.name}
                  </div>
                </button>
                <GripVertical className="h-3.5 w-3.5 text-[var(--ic-tertiary)] opacity-60 group-hover:opacity-100 shrink-0" />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
