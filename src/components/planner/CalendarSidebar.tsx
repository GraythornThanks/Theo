import React, { useMemo } from "react";
import { ChevronLeft, ChevronRight, Heart, X } from "lucide-react";
import { projectAnniversaries } from "@/lib/anniversaries";
import { cn } from "@/lib/utils";
import {
  computeVisibleCalRange,
  usePlannerStore,
} from "@/stores/plannerStore";
import {
  TaskDragHandleButton,
  useTaskDraggable,
} from "@/components/planner/PlannerDndContext";
import type { Task, TaskList } from "@/types/domain";
import {
  WEEK_MON_FIRST,
  addDays,
  calendarMonthDate,
  coversDate,
  iso,
  lunar,
  mdLabel,
  parseISO,
  startOfWeek,
  todayISO,
} from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented";
import { SheetClose } from "@/components/ui/sheet";
import { useCalendarViews, useChangeCalendarView } from "./useCalendarViews";

function CalendarDrawerViews() {
  const views = useCalendarViews();
  const current = usePlannerStore((s) => s.ui.calView);
  const changeView = useChangeCalendarView();
  const setMobileDrawerOpen = usePlannerStore((s) => s.setMobileDrawerOpen);

  return (
    <div className="mb-4 shrink-0 md:hidden">
      <div className="mb-2 flex items-center justify-between pl-1">
        <h2 className="text-[17px] font-semibold">日历视图</h2>
        <SheetClose asChild>
          <Button variant="ghost" size="icon" className="size-11" aria-label="关闭日历菜单">
            <X className="size-5" />
          </Button>
        </SheetClose>
      </div>
      <SegmentedControl
        ariaLabel="日历视图"
        className="grid grid-cols-4 sm:grid-cols-5 [&>button]:h-11 [&>button]:px-1"
        value={current}
        options={views}
        onChange={(view) => {
          changeView(view);
          setMobileDrawerOpen(false);
        }}
      />
    </div>
  );
}

function PendingPoolRow({
  task,
  list,
  selected,
  canDrag,
  onSelect,
}: {
  task: Task;
  list: TaskList;
  selected: boolean;
  canDrag: boolean;
  onSelect: () => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useTaskDraggable(
    `cal-pending:${task.id}`,
    task.id
  );

  return (
    <li
      ref={setNodeRef}
      className={cn(
        "group flex items-center gap-1.5 rounded-[6px] bg-card px-2 py-2 shadow-[var(--shadow-card)] transition-all",
        selected && "ic-selected",
        isDragging && "opacity-40"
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
        onClick={onSelect}
        className="min-w-0 flex-1 text-left cursor-pointer"
      >
        <div className="truncate text-[13px] font-medium text-foreground">
          {task.title || "未命名任务"}
        </div>
        <div className="text-[11.5px] text-muted-foreground truncate">
          {task.date ? "今天（未设时刻）" : list.name}
        </div>
      </button>
      {canDrag && (
        <TaskDragHandleButton
          title={task.title}
          attributes={attributes}
          listeners={listeners}
        />
      )}
    </li>
  );
}

export function CalendarSidebar({ inDrawer = false }: { inDrawer?: boolean }) {
  const setDialog = usePlannerStore((s) => s.setDialog);
  const setMobileDrawerOpen = usePlannerStore((s) => s.setMobileDrawerOpen);
  const tasks = usePlannerStore((s) => s.tasks);
  const ui = usePlannerStore((s) => s.ui);
  const canDrag = !inDrawer && ui.calView !== "agenda";
  const listOf = usePlannerStore((s) => s.listOf);
  const setUI = usePlannerStore((s) => s.setUI);

  const visibleCalRange = useMemo(
    () => computeVisibleCalRange(ui.calDate, ui.calView),
    [ui.calDate, ui.calView]
  );

  const curDate = parseISO(ui.calDate);
  const year = curDate.getFullYear();
  const month = curDate.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows = Math.ceil((((firstOfMonth.getDay() + 6) % 7) + daysInMonth) / 7);
  const gridStart = startOfWeek(firstOfMonth);
  const td = todayISO();
  const [rangeStart, rangeEnd] = visibleCalRange;

  const from = iso(gridStart);
  const openTasks = useMemo(() => projectAnniversaries(tasks.filter((t) => !t.done), from), [tasks, from]);

  const cells = useMemo(() => {
    return Array.from({ length: rows * 7 }, (_, i) => {
      const day = addDays(gridStart, i);
      const ds = iso(day);
      const hasTask = openTasks.some((t) => coversDate(t, ds));
      return {
        day,
        ds,
        lunarLabel: lunar(day)?.full,
        other: day.getMonth() !== month,
        isToday: ds === td,
        inRange: ds >= rangeStart && ds <= rangeEnd,
        isCur: ds === ui.calDate,
        hasTask,
      };
    });
  }, [rows, gridStart, openTasks, month, td, rangeStart, rangeEnd, ui.calDate]);

  const pending = useMemo(() => {
    const isHourly = ui.calView === "week" || ui.calView === "days3";
    return openTasks
      .filter((t) => t.kind !== "event" && !t.carryoverIgnored && (!t.date || (isHourly && t.date === td && !t.time && !t.endDate)))
      .sort((a, b) => b.pri - a.pri || a.order - b.order);
  }, [openTasks, ui.calView, td]);

  const shiftMonth = (dir: -1 | 1) => {
    setUI({ calDate: calendarMonthDate(curDate, year, month + dir) });
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-3 py-3.5 bg-background">
      {inDrawer && <CalendarDrawerViews />}
      {/* Mini Month Calendar Card */}
      <Card className="shrink-0 p-3">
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
            <span
              key={w}
              className="text-[11px] font-medium text-muted-foreground py-0.5"
            >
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
              title={c.lunarLabel}
              aria-description={c.lunarLabel}
              onClick={() => {
                setUI({ calDate: c.ds });
                if (inDrawer) setMobileDrawerOpen(false);
              }}
              className={cn(
                "relative h-7 rounded-[5px] text-[12px] tabular-nums transition-colors cursor-pointer",
                c.other ? "text-[var(--ic-tertiary)]" : "text-foreground",
                c.inRange &&
                  !c.isCur &&
                  "bg-[var(--ic-teal-soft)]/55 rounded-none first:rounded-l-[5px] last:rounded-r-[5px]",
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

      {inDrawer && (
        <Button type="button" variant="outline" className="touch-target mt-3" onClick={() => {
          setMobileDrawerOpen(false);
          setDialog({ kind: "anniversaries", date: ui.calDate });
        }}><Heart className="size-4" />生日与纪念日</Button>
      )}
      {/* Pending / Unscheduled Draggable Pool */}
      <div className="flex items-center justify-between pt-5 pb-1 px-1">
        <h2 className="text-[13px] font-semibold text-foreground">待安排</h2>
        <span className="text-[12px] text-muted-foreground tabular-nums">
          {pending.length}
        </span>
      </div>
      <p className="text-[12px] text-muted-foreground px-1 mb-2.5 leading-relaxed">
        {!canDrag
          ? "点任务打开详情，设置日期或跨日时间。"
          : ui.calView === "timeline"
            ? "按住右侧手柄拖到泳道任意一天即可排期，再拉边缘设跨日。"
            : "按住右侧手柄拖到日历格或时间格里即可排期。"}
      </p>

      {pending.length === 0 ? (
        <div className="rounded-[8px] bg-card/70 px-3 py-5 text-center text-[12.5px] text-muted-foreground">
          所有任务都已排入日程
        </div>
      ) : (
        <ul className="space-y-1.5 pb-6">
          {pending.map((t) => (
            <PendingPoolRow
              key={t.id}
              task={t}
              list={listOf(t.list)}
              selected={ui.sel === t.id}
              canDrag={canDrag}
              onSelect={() => {
                if (inDrawer) setMobileDrawerOpen(false);
                setUI({ sel: t.id });
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
