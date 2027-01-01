import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useDroppable } from "@dnd-kit/core";
import { Bell, ChevronDown, ChevronLeft, ChevronRight, Heart, Menu, Plus } from "lucide-react";
import { AnniversaryIcon, anniversaryPastel } from "@/components/planner/AnniversaryIcon";
import { anniversaryLabel, projectAnniversaries } from "@/lib/anniversaries";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { cn } from "@/lib/utils";
import {
  computeVisibleCalRange,
  shiftCalendarDate,
  usePlannerStore,
} from "@/stores/plannerStore";
import {
  usePlannerDnd,
  useTaskDraggable,
  type PlannerDropTargetData,
} from "@/components/planner/PlannerDndContext";
import type { CalendarView as CalendarViewMode, Task } from "@/types/domain";
import {
  WEEK_CN,
  WEEK_MON_FIRST,
  addDays,
  clamp,
  coversDate,
  dateText,
  dayWord,
  diffDays,
  durText,
  effectiveEndDate,
  endText,
  fromMin,
  iso,
  isoWeek,
  lunar,
  type LunarDate,
  mdLabel,
  nowMin,
  pad,
  parseISO,
  spanDays,
  startOfWeek,
  toMin,
  todayISO,
} from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TaskCheckbox } from "@/components/ui/checkbox";
import { SegmentedControl } from "@/components/ui/segmented";
import { ScreenTitle } from "@/components/ui/screen-title";
import { TimelineView } from "@/components/planner/TimelineView";
import { CalendarDayButton } from "@/components/planner/CalendarDayButton";
import { LunarLabel } from "@/components/planner/LunarLabel";
import { calendarTaskMark, ignoredHint, isIgnoredTask } from "@/components/planner/calendarTaskMark";
import { TaskIgnoreButton } from "@/components/planner/TaskIgnoreButton";
import { MonthJump, useMonthSwipe } from "@/components/planner/MonthNavigation";
import { CALENDAR_VIEWS, useCalendarViews, useChangeCalendarView } from "@/components/planner/useCalendarViews";

const HOUR_H = 48;

function rangeLabel([start, end]: [string, string]) {
  const crossYear = start.slice(0, 4) !== end.slice(0, 4);
  const label = (ds: string) => (crossYear ? ds.slice(0, 4) + "年" : "") + mdLabel(ds);
  return `${label(start)}–${label(end)}`;
}

function shortRangeLabel([start, end]: [string, string]) {
  const first = parseISO(start);
  const last = parseISO(end);
  if (first.getMonth() === last.getMonth()) {
    return `${first.getMonth() + 1}月${first.getDate()}–${last.getDate()}日`;
  }
  return `${first.getMonth() + 1}/${first.getDate()}–${last.getMonth() + 1}/${last.getDate()}`;
}

interface TimedPlacement {
  task: Task;
  startMin: number;
  endMin: number;
  col: number;
  cols: number;
}

function layoutDay(tasks: Task[]): TimedPlacement[] {
  const evs = tasks
    .filter((t) => Boolean(t.time))
    .map((t) => {
      const s = toMin(t.time!);
      return {
        task: t,
        startMin: s,
        endMin: Math.min(24 * 60, s + Math.max(15, t.dur || 60)),
        col: 0,
        cols: 1,
      };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const out: TimedPlacement[] = [];
  let cluster: TimedPlacement[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -1;

  const flush = () => {
    for (const ev of cluster) {
      ev.cols = colEnds.length;
      out.push(ev);
    }
    cluster = [];
    colEnds = [];
    clusterEnd = -1;
  };

  for (const ev of evs) {
    if (cluster.length && ev.startMin >= clusterEnd) flush();
    let c = colEnds.findIndex((e) => e <= ev.startMin);
    if (c === -1) {
      c = colEnds.length;
      colEnds.push(ev.endMin);
    } else {
      colEnds[c] = ev.endMin;
    }
    ev.col = c;
    cluster.push(ev);
    clusterEnd = Math.max(clusterEnd, ev.endMin);
  }
  flush();
  return out;
}

export function CalendarPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const lists = usePlannerStore((s) => s.lists);
  const storedTasks = usePlannerStore((s) => s.tasks);
  const openTask = usePlannerStore((s) => s.openTask);
  const ui = usePlannerStore((s) => s.ui);
  const listOf = usePlannerStore((s) => s.listOf);
  const setUI = usePlannerStore((s) => s.setUI);
  const mobileDrawerOpen = usePlannerStore((s) => s.mobileDrawerOpen);
  const setMobileDrawerOpen = usePlannerStore((s) => s.setMobileDrawerOpen);
  const startCalendarTask = usePlannerStore((s) => s.startCalendarTask);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const updateTask = usePlannerStore((s) => s.updateTask);

  const compact = useMediaQuery("(width < 640px)");
  const mobileHeader = useMediaQuery("(width < 768px)");
  const updateCalView = useChangeCalendarView();
  const calendarViews = useCalendarViews();
  const focusRequest = usePlannerStore((s) => s.calendarFocusRequest);
  const paramView = searchParams.get("view");
  const paramScope = searchParams.get("scope");

  const linkedView = CALENDAR_VIEWS.find((v) => v.value === paramView)?.value;
  const requestedView = linkedView ?? ui.calView;
  const view = calendarViews.some((v) => v.value === requestedView) ? requestedView : "days3";
  const requestedScope = paramScope || ui.tlScope;
  const effectiveTlScope = lists.some((l) => l.id === requestedScope) ? requestedScope : "all";

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = "日历与时间线 | Theo";
    }
  }, []);

  useEffect(() => {
    const patch: Partial<typeof ui> = {};
    if (view !== ui.calView) patch.calView = view;
    const replaceView = linkedView && linkedView !== view;
    const invalidScope = paramScope && paramScope !== effectiveTlScope;
    if (replaceView || invalidScope) {
      const params = new URLSearchParams(searchParams);
      if (replaceView) params.set("view", view);
      if (invalidScope || view !== "timeline") params.delete("scope");
      setSearchParams(params, { replace: true });
    }
    if (effectiveTlScope !== ui.tlScope) {
      patch.tlScope = effectiveTlScope;
    }
    if (Object.keys(patch).length > 0) {
      setUI(patch);
    }
  }, [view, linkedView, paramScope, effectiveTlScope, ui.calView, ui.tlScope, setUI, searchParams, setSearchParams]);

  const updateTlScope = (nextScope: string) => {
    setUI({ tlScope: nextScope });
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("view", "timeline");
    nextParams.set("scope", nextScope);
    setSearchParams(nextParams, { replace: true });
  };

  const visibleCalRange = useMemo(
    () => computeVisibleCalRange(ui.calDate, view),
    [ui.calDate, view]
  );

  const anchor = useMemo(() => parseISO(ui.calDate), [ui.calDate]);
  const from = view === "month" ? iso(startOfWeek(parseISO(visibleCalRange[0]))) : visibleCalRange[0];
  const tasks = useMemo(() => projectAnniversaries(storedTasks, from), [storedTasks, from]);
  const td = todayISO();
  const addOnDay = (date: string, time: string | null = null) =>
    setDialog({ kind: "calendar-entry", date, time });

  const shiftCal = (dir: -1 | 1) => {
    setUI({ calDate: shiftCalendarDate(ui.calDate, view, dir) });
  };
  const monthSwipe = useMonthSwipe(shiftCal);

  const titleParts = useMemo(() => {
    if (view === "timeline" || view === "agenda") {
      return {
        bold: view === "timeline" ? "时间线" : "日程",
        light: ` ${view === "timeline" ? shortRangeLabel(visibleCalRange) : rangeLabel(visibleCalRange)}`,
      };
    }
    if (view === "week" || view === "days3") {
      const s = view === "week" ? startOfWeek(anchor) : anchor;
      return {
        bold: `${s.getFullYear()}年${s.getMonth() + 1}月`,
        light: ` 第 ${isoWeek(s)} 周`,
      };
    }
    return {
      bold: `${anchor.getFullYear()}年${anchor.getMonth() + 1}月`,
      light: "",
    };
  }, [view, anchor, visibleCalRange]);

  const mobileTitle = view === "month" ? titleParts.bold : shortRangeLabel(visibleCalRange);

  return (
    <div className="h-full flex flex-col overflow-hidden" {...(view === "month" ? monthSwipe : {})}>
      <span id={ignoredHint.id} hidden>{ignoredHint.text}</span>
      <header className="calendar-head flex shrink-0 items-center py-2 pl-4 pr-2 max-[420px]:px-1 md:flex-wrap md:gap-3 md:px-6 md:pt-5 md:pb-3.5">
        {mobileHeader && view !== "month" ? (
          <h1
            className="min-w-0 flex-1"
            aria-label={titleParts.bold + titleParts.light}
          >
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={mobileDrawerOpen}
              aria-label={`${mobileTitle}，切换日历视图、选择日期或查看待安排任务`}
              onClick={() => setMobileDrawerOpen(true)}
              className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-md text-[19px] max-[380px]:text-[17px] max-[350px]:text-[14px] max-[350px]:gap-0 font-semibold tracking-tight tabular-nums cursor-pointer"
            >
              <span className="whitespace-nowrap">{mobileTitle}</span>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </h1>
        ) : (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              className="touch-target -ml-2 max-md:size-11 max-[420px]:-ml-1 lg:hidden"
              aria-label="打开迷你日历与待安排"
              onClick={() => setMobileDrawerOpen(true)}
            >
              <Menu className="size-5" />
            </Button>
            {view === "month" ? (
              <h1><MonthJump anchor={anchor} /></h1>
            ) : (
              <ScreenTitle bold={titleParts.bold} light={titleParts.light} />
            )}
          </>
        )}

        <div className="ml-auto flex max-w-full items-center max-md:shrink-0 md:flex-wrap md:gap-2">
          {!mobileHeader && (
            <SegmentedControl<CalendarViewMode>
              ariaLabel="日历视图"
              size="sm"
              value={view}
              onChange={updateCalView}
              options={calendarViews}
            />
          )}
          <div className="inline-flex items-center md:gap-1 md:rounded-[6px] md:bg-card md:p-0.5 md:shadow-[var(--shadow-card)]">
            <Button
              variant="ghost"
              size="icon-sm"
              className="touch-target max-md:size-11"
              aria-label="上一段"
              title="上一段（←）"
              onClick={() => shiftCal(-1)}
            >
              <ChevronLeft className="size-5 md:size-4" />
            </Button>
            <button
              type="button"
              title="回到今天（T）"
              onClick={() => setUI({ calDate: td })}
              className="touch-target h-11 min-w-11 md:h-7 md:min-w-0 md:px-2.5 rounded-[5px] text-[14px] md:text-[13px] font-medium text-foreground hover:bg-[var(--ic-hover)] cursor-pointer"
            >
              今天
            </button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="touch-target max-md:size-11"
              aria-label="下一段"
              title="下一段（→）"
              onClick={() => shiftCal(1)}
            >
              <ChevronRight className="size-5 md:size-4" />
            </Button>
          </div>

          <Button
            variant="outline"
            size="sm"
            aria-haspopup="dialog"
            className="touch-target hidden md:inline-flex"
            onClick={() => setDialog({ kind: "anniversaries", date: ui.calDate })}
          >
            <Heart className="size-4" />生日与纪念日
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDialog({
              kind: "calendar-entry",
              date: ui.calDate,
              mode: "event",
            })}
            aria-haspopup="dialog"
            className={cn(
              "touch-target max-md:h-11 max-md:w-11 max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:text-[14px]",
              view === "month" && "max-[375px]:hidden"
            )}
          >
            <Bell className="hidden size-4 md:block" />
            事件
          </Button>
          <Button
            size="sm"
            onClick={startCalendarTask}
            aria-label="新建待办"
            className="touch-target max-md:size-11 max-md:bg-transparent max-md:p-0 max-md:text-foreground"
          >
            <Plus className={cn("size-6 md:size-4", view === "month" && "max-md:hidden")} />
            <span className={view === "month" ? "text-[14px]" : "hidden md:inline"}>
              待办
            </span>
          </Button>
        </div>
      </header>

      {/* Active Calendar View Body */}
      {view === "timeline" && (
        <TimelineView
          range={visibleCalRange}
          compact={compact}
          scopeOverride={effectiveTlScope}
          onScopeChange={updateTlScope}
        />
      )}
      {view === "month" && (
        <MonthGrid
          compact={compact}
          anchor={anchor}
          tasks={tasks}
          selId={ui.sel}
          listOf={listOf}
          onSelect={openTask}
          onPickDay={(ds) => setUI({ calDate: ds, sel: null })}
          onGotoDay={(ds) => updateCalView("days3", ds)}
          onCreateOnDay={addOnDay}
        />
      )}
      {(view === "week" || view === "days3") && (
        <WeekTimeGrid
          anchor={anchor}
          dayCount={view === "week" ? 7 : 3}
          tasks={tasks}
          selId={ui.sel}
          listOf={listOf}
          onSelect={openTask}
          onCreateSlot={addOnDay}
          onUpdateTask={updateTask}
        />
      )}
      {view === "agenda" && (
        <AgendaList
          key={focusRequest}
          range={visibleCalRange}
          onCreate={addOnDay}
          tasks={tasks}
          selId={ui.sel}
          listOf={listOf}
          onSelect={openTask}
        />
      )}
    </div>
  );
}

/* ================= Month View ================= */

function DraggableMonthChip({
  task,
  ds,
  listPastel,
  selected,
  multi,
  isStart,
  isEnd,
  onSelect,
}: {
  task: Task;
  ds: string;
  listPastel: string;
  selected: boolean;
  multi: boolean;
  isStart: boolean;
  isEnd: boolean;
  onSelect: () => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useTaskDraggable(
    `cal-month:${ds}:${task.id}`,
    task.id,
    Boolean(task.anniversary)
  );
  const mark = calendarTaskMark(task, attributes["aria-describedby"]);
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...(!task.anniversary && attributes)}
      {...(!task.anniversary && listeners)}
      {...mark.hint}
      onClick={onSelect}
      className={cn(
        "relative flex items-center gap-1 h-[20px] px-1.5 text-[11.5px] text-left text-foreground truncate transition-shadow",
        task.anniversary ? anniversaryPastel(task.anniversaryKind) : `drag-handle pastel-${listPastel}`,
        task.anniversary && "cursor-pointer",
        multi
          ? cn(
              isStart && "rounded-l-[4px]",
              isEnd && "rounded-r-[4px]",
              !isStart && !isEnd && "rounded-none"
            )
          : "rounded-[4px]",
        selected && "ic-selected font-semibold",
        task.done && "opacity-45",
        mark.decoration,
        isDragging && "opacity-35"
      )}
    >
      {task.anniversary ? <AnniversaryIcon kind={task.anniversaryKind} className="size-3" />
        : task.kind === "event" && <Bell aria-label="事件" className="size-3 shrink-0" />}
      {task.time && (
        <span className="hidden sm:inline opacity-70 tabular-nums shrink-0">
          {task.time}
        </span>
      )}
      <span className="truncate">{task.title || "未命名任务"}</span>
    </button>
  );
}

function DroppableMonthCell({
  day,
  ds,
  lu,
  dayTasks,
  isOther,
  isToday,
  selected,
  selId,
  listOf,
  onSelect,
  onPickDay,
  onCreateOnDay,
}: {
  day: Date;
  ds: string;
  lu: LunarDate | null;
  dayTasks: Task[];
  isOther: boolean;
  isToday: boolean;
  selected: boolean;
  selId: string | null;
  listOf: (id: string) => { emoji: string; name: string; pastel: string };
  onSelect: (id: string) => void;
  onPickDay: (ds: string) => void;
  onCreateOnDay: (ds: string) => void;
}) {
  const dropData: PlannerDropTargetData = { kind: "cal-month-day", date: ds };
  const { setNodeRef, isOver } = useDroppable({
    id: `cal-month-day:${ds}`,
    data: dropData,
  });

  const shown = dayTasks.slice(0, 3);
  const more = dayTasks.length - shown.length;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "relative min-w-0 min-h-[60px] flex flex-col gap-1 p-1.5 border-r border-b border-border/70 transition-colors",
        isOther && "bg-background/60",
        selected && "ic-selected bg-[var(--pastel-mint)]/35",
        isOver && "drop-highlight"
      )}
    >
      <div className="flex items-center gap-1.5 px-0.5">
        <CalendarDayButton
          date={ds}
          lunarLabel={lu?.full}
          count={dayTasks.length}
          selected={selected}
          onPick={onPickDay}
          onAdd={onCreateOnDay}
          className={cn(
            "h-6 min-w-[24px] px-1 rounded-[5px] text-[12.5px] font-semibold tabular-nums after:absolute after:inset-0",
            isToday
              ? "bg-primary text-primary-foreground"
              : isOther
                ? "text-[var(--ic-tertiary)] font-normal hover:bg-[var(--ic-hover)]"
                : "text-foreground hover:bg-[var(--ic-hover)]"
          )}
        >
          {day.getDate()}
        </CalendarDayButton>
        <LunarLabel value={lu} className="truncate" />
      </div>

      <div className="flex flex-col gap-0.5 min-w-0">
        {shown.map((t) => {
          const list = listOf(t.list);
          const end = effectiveEndDate(t)!;
          const multi = end > t.date!;
          return (
            <DraggableMonthChip
              key={t.id}
              task={t}
              ds={ds}
              listPastel={list.pastel}
              selected={selId === t.id}
              multi={multi}
              isStart={t.date === ds}
              isEnd={end === ds}
              onSelect={() => onSelect(t.id)}
            />
          );
        })}
        {more > 0 && (
          <button
            type="button"
            onClick={() => onPickDay(ds)}
            className="relative px-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            还有 {more} 件
          </button>
        )}
      </div>
    </div>
  );
}

function MonthAgenda({
  date, dayTasks, monthTasks, selId, listOf, onSelect, onGotoDay, onCreateOnDay,
}: {
  date: string;
  dayTasks: Task[];
  monthTasks: Task[];
  selId: string | null;
  listOf: (id: string) => { emoji: string; name: string; pastel: string };
  onSelect: (id: string) => void;
  onGotoDay: (ds: string) => void;
  onCreateOnDay: (ds: string) => void;
}) {
  const [showMonth, setShowMonth] = useState(false);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const heading = useRef<HTMLHeadingElement>(null);
  const tasks = showMonth ? monthTasks : dayTasks;
  const dayLabel = mdLabel(date);
  const selectedLunar = showMonth ? null : lunar(parseISO(date));

  useEffect(() => {
    if (showMonth) heading.current?.scrollIntoView({ block: "nearest" });
  }, [showMonth]);

  return (
    <section
      aria-label={showMonth ? "本月日程" : `${dayLabel}的日程`}
      className="min-w-0 flex flex-col sm:min-h-0 sm:h-[30%] @min-[920px]:h-auto @min-[920px]:w-[288px]"
    >
      <div className="flex shrink-0 items-center gap-1">
        <h2 ref={heading} aria-live="polite" className="mr-auto text-[16px] font-semibold tabular-nums">
          {showMonth ? "本月日程" : dayLabel}
          <span className="ml-2 text-[13px] font-normal text-muted-foreground">
            {showMonth ? `${tasks.length} 项` : WEEK_CN[parseISO(date).getDay()]}
          </span>
        </h2>
        {showMonth ? (
          <Button className="touch-target" size="sm" variant="ghost" onClick={() => setShowMonth(false)}>
            返回{dayLabel}
          </Button>
        ) : (
          <>
            <Button
              variant="ghost"
              size="sm"
              className="touch-target gap-0.5 px-2"
              aria-label={`从${dayLabel}查看 3 日`}
              onClick={() => onGotoDay(date)}
            >
              3 日 <ChevronRight className="size-3.5" />
            </Button>
            <Button
              size="sm"
              className="touch-target gap-1"
              aria-label={`为${dayLabel}添加事项`}
              aria-haspopup="dialog"
              onClick={() => onCreateOnDay(date)}
            >
              <Plus className="size-4" />添加
            </Button>
          </>
        )}
      </div>
      {!showMonth && (
        <div className="mt-0.5 flex items-center justify-between gap-1">
          <p className="text-[13px] text-muted-foreground" aria-live="polite">{selectedLunar?.full}</p>
          <Button type="button" size="sm" variant="ghost" className="touch-target shrink-0 gap-1 px-2 md:hidden"
            aria-haspopup="dialog" onClick={() => setDialog({ kind: "anniversaries", date })}>
            <Heart className="size-4" />生日与纪念日
          </Button>
        </div>
      )}
      <div key={showMonth ? "month" : "day"} className="mt-2 min-h-0 sm:overflow-y-auto p-0.5">
        {tasks.length > 0 ? (
          <CalendarTaskList tasks={tasks} selId={selId} listOf={listOf} onSelect={onSelect} showDate={showMonth} />
        ) : (
          <p className="py-4 text-center text-[14px] text-muted-foreground">
            {showMonth ? "本月还没有日程" : "这一天还没有日程"}
          </p>
        )}
        {!showMonth && (
          <Button
            variant="ghost"
            size="sm"
            className="touch-target mt-2 w-full"
            onClick={() => setShowMonth(true)}
          >
            查看本月日程（{monthTasks.length}）
          </Button>
        )}
      </div>
    </section>
  );
}

function MonthGrid({
  compact,
  anchor,
  tasks,
  selId,
  listOf,
  onSelect,
  onPickDay,
  onGotoDay,
  onCreateOnDay,
}: {
  compact: boolean;
  anchor: Date;
  tasks: Task[];
  selId: string | null;
  listOf: (id: string) => { emoji: string; name: string; pastel: string };
  onSelect: (id: string) => void;
  onPickDay: (ds: string) => void;
  onGotoDay: (ds: string) => void;
  onCreateOnDay: (ds: string) => void;
}) {
  const first = useMemo(() => new Date(anchor.getFullYear(), anchor.getMonth(), 1), [anchor]);
  const dim = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const rows = Math.ceil((((first.getDay() + 6) % 7) + dim) / 7);
  const start = useMemo(() => startOfWeek(first), [first]);
  const td = todayISO();

  const datedTasks = useMemo(() => tasks.filter((t) => Boolean(t.date)), [tasks]);

  const cells = useMemo(() => {
    return Array.from({ length: rows * 7 }, (_, i) => {
      const day = addDays(start, i);
      const ds = iso(day);
      const lu = lunar(day);
      const dayTasks = datedTasks
        .filter((t) => coversDate(t, ds))
        .sort(
          (a, b) =>
            Number(a.done) - Number(b.done) ||
            spanDays(b) - spanDays(a) ||
            (a.time || "").localeCompare(b.time || "") ||
            b.pri - a.pri
        );
      return { day, ds, lu, dayTasks };
    });
  }, [rows, start, datedTasks]);

  const focusRequest = usePlannerStore((s) => s.calendarFocusRequest);
  const selectedDate = iso(anchor);
  // A task spanning several days gets a marker on each day but only one month list entry.
  const monthTasks = cells.flatMap(({ day, ds, dayTasks }) =>
    day.getMonth() === first.getMonth()
      ? dayTasks.filter((task) => task.date === ds || day.getDate() === 1)
      : []
  );
  const agenda = (
    <MonthAgenda
      key={focusRequest}
      date={selectedDate}
      dayTasks={cells.find((cell) => cell.ds === selectedDate)?.dayTasks ?? []}
      monthTasks={monthTasks}
      selId={selId}
      listOf={listOf}
      onSelect={onSelect}
      onGotoDay={onGotoDay}
      onCreateOnDay={onCreateOnDay}
    />
  );

  if (compact) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-4 space-y-3">
        <Card className="px-1 pt-2 pb-1.5">
          <div className="grid grid-cols-7 text-center text-[12.5px] font-medium text-muted-foreground">
            {WEEK_MON_FIRST.map((w) => <span key={w}>周{w}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7">
            {cells.map(({ day, ds, lu, dayTasks }) => {
              const other = day.getMonth() !== first.getMonth();
              const today = ds === td;
              return (
                <CalendarDayButton
                  key={ds}
                  date={ds}
                  lunarLabel={lu?.full}
                  count={dayTasks.length}
                  selected={ds === selectedDate}
                  onPick={onPickDay}
                  onAdd={onCreateOnDay}
                  className={cn(
                    "flex min-w-0 flex-col items-center justify-center gap-0.5 h-[56px] rounded-[6px] active:bg-muted",
                    today && "bg-accent",
                    ds === selectedDate && "ic-selected bg-[var(--pastel-mint)]",
                    other && "opacity-50"
                  )}
                >
                  <span className={cn(
                    "text-[16px] tabular-nums leading-5",
                    today ? "font-bold" : "font-medium"
                  )}>{day.getDate()}</span>
                  <LunarLabel value={lu} className="text-[11.5px] leading-[15px] max-[350px]:text-[10.5px]" />
                  <span aria-hidden="true" className="flex h-2 items-center gap-[3px]">
                    {dayTasks.slice(0, 3).map((task) => task.anniversary ? (
                      <AnniversaryIcon key={task.id} kind={task.anniversaryKind} className="size-2.5 stroke-[2.5]" />
                    ) : isIgnoredTask(task) ? (
                      <span key={task.id} className="h-0.5 w-1.5 rounded-full bg-[var(--pri-2)]" />
                    ) : (
                      <span
                        key={task.id}
                        className={cn("size-1.5 rounded-full", task.done && "opacity-40", task.kind === "event" && "rotate-45 rounded-[1px]")}
                        style={{ backgroundColor: markerColor(listOf(task.list).pastel) }}
                      />
                    ))}
                    {dayTasks.length > 3 && <Plus className="size-2.5" strokeWidth={3} />}
                  </span>
                </CalendarDayButton>
              );
            })}
          </div>
        </Card>
        {agenda}
      </div>
    );
  }

  return (
    <div className="@container flex-1 min-h-0 px-6 pb-4">
      <div className="flex h-full flex-col gap-4 @min-[920px]:flex-row">
        <Card className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <div className="grid grid-cols-7 border-b border-border py-2 text-[12px] font-medium text-muted-foreground">
            {WEEK_MON_FIRST.map((w) => (
              <span key={w} className="px-2.5">
                周{w}
              </span>
            ))}
          </div>
          <div
            className="flex-1 min-h-0 grid grid-cols-7 overflow-y-auto"
            style={{ gridTemplateRows: `repeat(${rows}, minmax(max-content, 1fr))` }}
          >
            {cells.map(({ day, ds, lu, dayTasks }) => (
              <DroppableMonthCell
                key={ds}
                day={day}
                ds={ds}
                lu={lu}
                dayTasks={dayTasks}
                isOther={day.getMonth() !== anchor.getMonth()}
                isToday={ds === td}
                selected={ds === selectedDate}
                selId={selId}
                listOf={listOf}
                onSelect={onSelect}
                onPickDay={onPickDay}
                onCreateOnDay={onCreateOnDay}
              />
            ))}
          </div>
        </Card>
        {agenda}
      </div>
    </div>
  );
}

/* ================= Week / 3-Day Hourly Time Grid ================= */

function DroppableAllDayCell({
  ds,
  alldayTasks,
  selId,
  listOf,
  onSelect,
  onCreateSlot,
}: {
  ds: string;
  alldayTasks: Task[];
  selId: string | null;
  listOf: (id: string) => { emoji: string; name: string; pastel: string };
  onSelect: (id: string) => void;
  onCreateSlot: (ds: string, time: string | null) => void;
}) {
  const dropData: PlannerDropTargetData = { kind: "cal-allday", date: ds };
  const { setNodeRef, isOver } = useDroppable({
    id: `cal-allday:${ds}`,
    data: dropData,
  });

  return (
    <div
      ref={setNodeRef}
      onDoubleClick={(e) => {
        if (!(e.target as HTMLElement).closest("button")) onCreateSlot(ds, null);
      }}
      className={cn(
        "flex flex-col gap-1 p-1 max-h-[82px] overflow-y-auto border-r border-border/60 last:border-r-0 transition-colors",
        isOver && "drop-highlight"
      )}
    >
      {alldayTasks.map((t) => {
        const list = listOf(t.list);
        const mark = calendarTaskMark(t);
        return (
          <button
            key={t.id}
            type="button"
            {...mark.hint}
            onClick={() => onSelect(t.id)}
            className={cn(
              "h-[20px] shrink-0 px-1.5 rounded-[4px] text-[11.5px] text-left truncate text-foreground cursor-pointer",
              t.anniversary ? anniversaryPastel(t.anniversaryKind) : `pastel-${list.pastel}`,
              selId === t.id && "ic-selected font-semibold",
              t.done && "opacity-45",
              mark.decoration
            )}
          >
            {t.anniversary ? <AnniversaryIcon kind={t.anniversaryKind} className="mr-1 inline size-3" />
              : t.kind === "event" && <Bell aria-label="事件" className="mr-1 inline size-3" />}
            {t.title || "未命名任务"}
          </button>
        );
      })}
    </div>
  );
}

function DraggableTimedBlock({
  placement,
  listPastel,
  liveDur,
  selected,
  onSelect,
  onStartResize,
}: {
  placement: TimedPlacement;
  listPastel: string;
  liveDur: number;
  selected: boolean;
  onSelect: () => void;
  onStartResize: (e: React.PointerEvent) => void;
}) {
  const { task, startMin, col, cols } = placement;
  const liveEnd = Math.min(24 * 60, startMin + liveDur);
  const { setNodeRef, attributes, listeners, isDragging } = useTaskDraggable(
    `cal-timed:${task.id}`,
    task.id
  );
  const mark = calendarTaskMark(task, attributes["aria-describedby"]);

  return (
    <div
      ref={setNodeRef}
      data-ev
      {...attributes}
      {...listeners}
      {...mark.hint}
      onClick={onSelect}
      style={{
        top: `${(startMin * HOUR_H) / 60}px`,
        height: `${Math.max(22, (liveDur * HOUR_H) / 60 - 2)}px`,
        left: `calc(${((col / cols) * 100).toFixed(2)}% + 2px)`,
        width: `calc(${(100 / cols).toFixed(2)}% - 4px)`,
      }}
      className={cn(
        "drag-handle absolute z-[5] overflow-hidden rounded-[6px] border px-2 py-1 text-[12px] leading-tight",
        `pastel-${listPastel}`,
        selected && "ic-selected border-transparent z-[8]",
        task.done && "opacity-50",
        mark.decoration,
        isDragging && "opacity-35"
      )}
    >
      <div className="font-semibold text-foreground truncate">
        {task.kind === "event" && <Bell aria-label="事件" className="mr-1 inline size-3" />}
        {task.title || "未命名任务"}
      </div>
      {liveDur > 30 && (
        <div className="text-[11px] text-muted-foreground tabular-nums">
          {task.time}–{endText(liveEnd)}
        </div>
      )}
      <div
        title="拖动底边调整时长"
        onPointerDown={onStartResize}
        className="drag-handle absolute inset-x-0 bottom-0 h-2.5 !cursor-ns-resize"
      />
    </div>
  );
}

function DroppableHourColumn({
  ds,
  isToday,
  timed,
  selId,
  resizing,
  listOf,
  onSelect,
  onCreateSlot,
  onStartResize,
}: {
  ds: string;
  isToday: boolean;
  timed: TimedPlacement[];
  selId: string | null;
  resizing: { pointerId: number; task: Task; dur: number; startY: number } | null;
  listOf: (id: string) => { emoji: string; name: string; pastel: string };
  onSelect: (id: string) => void;
  onCreateSlot: (ds: string, time: string | null) => void;
  onStartResize: (e: React.PointerEvent, task: Task) => void;
}) {
  const colRef = useRef<HTMLDivElement | null>(null);
  const { dragPointer } = usePlannerDnd();

  const resolveSnappedMin = (): number => {
    if (!dragPointer || !colRef.current) return 9 * 60;
    const rect = colRef.current.getBoundingClientRect();
    return clamp(
      Math.round((((dragPointer.clientY - rect.top) / HOUR_H) * 60) / 15) * 15,
      0,
      1425
    );
  };

  const dropData: PlannerDropTargetData = {
    kind: "cal-hourcol",
    date: ds,
    resolveTime: () => fromMin(resolveSnappedMin()),
  };

  const { setNodeRef, isOver } = useDroppable({
    id: `cal-hourcol:${ds}`,
    data: dropData,
  });

  const previewMin = isOver ? resolveSnappedMin() : null;

  return (
    <div
      ref={(el) => {
        colRef.current = el;
        setNodeRef(el);
      }}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest("[data-ev]")) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const min = clamp(
          Math.floor(((e.clientY - rect.top) / HOUR_H) * 2) * 30,
          0,
          1410
        );
        onCreateSlot(ds, fromMin(min));
      }}
      className={cn(
        "relative border-r border-border/60 last:border-r-0",
        isToday && "bg-[var(--pastel-mint)]/18"
      )}
      style={{
        backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${HOUR_H}px)`,
      }}
    >
      {isToday && (
        <div
          aria-hidden="true"
          style={{ top: `${(nowMin() * HOUR_H) / 60}px` }}
          className="absolute left-0 right-0 z-[1] border-t-2 border-primary pointer-events-none"
        >
          <span className="absolute -left-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
        </div>
      )}

      {previewMin !== null && (
        <div
          style={{
            top: `${(previewMin * HOUR_H) / 60}px`,
            height: `${Math.max(20, (60 * HOUR_H) / 60 - 2)}px`,
          }}
          className="absolute left-1 right-1 z-20 rounded-[6px] border-[1.5px] border-dashed border-primary bg-primary/12 px-1.5 py-0.5 text-[11px] font-semibold text-foreground pointer-events-none tabular-nums"
        >
          {fromMin(previewMin)}–{endText(previewMin + 60)}
        </div>
      )}

      {timed.map((placement) => {
        const { task, startMin, endMin } = placement;
        const list = listOf(task.list);
        const liveDur =
          resizing?.task.id === task.id ? resizing.dur : endMin - startMin;
        return (
          <DraggableTimedBlock
            key={task.id}
            placement={placement}
            listPastel={list.pastel}
            liveDur={liveDur}
            selected={selId === task.id}
            onSelect={() => onSelect(task.id)}
            onStartResize={(e) => onStartResize(e, task)}
          />
        );
      })}
    </div>
  );
}

function WeekTimeGrid({
  anchor,
  dayCount,
  tasks,
  selId,
  listOf,
  onSelect,
  onCreateSlot,
  onUpdateTask,
}: {
  anchor: Date;
  dayCount: number;
  tasks: Task[];
  selId: string | null;
  listOf: (id: string) => { emoji: string; name: string; pastel: string };
  onSelect: (id: string) => void;
  onCreateSlot: (ds: string, time: string | null) => void;
  onUpdateTask: (
    id: string,
    patch: Partial<Task>,
    options?: { toastMsg?: string; withUndo?: boolean }
  ) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [resizing, setResizing] = useState<{
    pointerId: number;
    task: Task;
    dur: number;
    startY: number;
  } | null>(null);
  const resizingRef = useRef(resizing);
  resizingRef.current = resizing;

  const start = dayCount === 7 ? startOfWeek(anchor) : anchor;
  const days = Array.from({ length: dayCount }, (_, i) => iso(addDays(start, i)));
  const td = todayISO();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 7 * HOUR_H - 12;
    }
  }, [dayCount]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const r = resizingRef.current;
      if (!r || e.pointerId !== r.pointerId) return;
      const startMin = toMin(r.task.time!);
      const deltaMin =
        Math.round((((e.clientY - r.startY) / HOUR_H) * 60) / 15) * 15;
      const nextDur = clamp((r.task.dur || 60) + deltaMin, 15, 24 * 60 - startMin);
      setResizing({ ...r, dur: nextDur });
    };
    const finishResize = (commit: boolean, pointerId?: number) => {
      const r = resizingRef.current;
      if (!r) return;
      if (pointerId !== undefined && pointerId !== r.pointerId) return;
      document.documentElement.classList.remove("is-resizing-y");
      setResizing(null);
      if (commit && r.dur !== r.task.dur) {
        onUpdateTask(
          r.task.id,
          { dur: r.dur },
          { toastMsg: `时长改为 ${durText(r.dur)}`, withUndo: true }
        );
      }
    };
    const onUp = (e: PointerEvent) => finishResize(true, e.pointerId);
    const onCancel = (e: PointerEvent) => finishResize(false, e.pointerId);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && resizingRef.current) {
        e.preventDefault();
        finishResize(false);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onUpdateTask]);

  return (
    <div className="flex-1 min-h-0 flex flex-col px-4 sm:px-6 pb-4">
      <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Header Days */}
        <div
          className="grid border-b border-border shrink-0"
          style={{
            gridTemplateColumns: `52px repeat(${dayCount}, minmax(0, 1fr))`,
          }}
        >
          <div className="border-r border-border/60" />
          {days.map((ds) => {
            const dd = parseISO(ds);
            const lu = lunar(dd);
            const isToday = ds === td;
            return (
              <button
                key={ds}
                type="button"
                aria-label={`为${mdLabel(ds)}添加事项`}
                aria-description={lu?.full}
                title={lu?.full}
                aria-haspopup="dialog"
                onClick={() => onCreateSlot(ds, null)}
                className={cn(
                  "@container flex min-h-11 flex-wrap content-center items-center justify-center gap-x-1 px-1 py-1 border-r border-border/60 last:border-r-0 cursor-pointer hover:bg-muted",
                  isToday && "bg-[var(--pastel-mint)]/45"
                )}
              >
                <span
                  className={cn(
                    "text-[12px]",
                    isToday
                      ? "text-primary font-semibold"
                      : "text-muted-foreground"
                  )}
                >
                  {WEEK_CN[dd.getDay()]}
                </span>
                <span
                  className={cn(
                    "inline-grid place-items-center h-6 min-w-[24px] px-1 rounded-[5px] text-[14px] font-semibold tabular-nums",
                    isToday
                      ? "bg-primary text-primary-foreground"
                      : "text-foreground"
                  )}
                >
                  {dd.getDate()}
                </span>
                <LunarLabel value={lu} className="order-last basis-full @min-[120px]:order-none @min-[120px]:basis-auto" />
                <Plus className="hidden @min-[80px]:block size-3.5 text-muted-foreground" />
              </button>
            );
          })}
        </div>

        {/* All-day & Multi-day Strip */}
        <div
          className="grid border-b border-border shrink-0 min-h-[34px]"
          style={{
            gridTemplateColumns: `52px repeat(${dayCount}, minmax(0, 1fr))`,
          }}
        >
          <div className="flex items-center justify-end pr-2 text-[11px] text-muted-foreground border-r border-border/60">
            全天
          </div>
          {days.map((ds) => (
            <DroppableAllDayCell
              key={ds}
              ds={ds}
              alldayTasks={tasks.filter(
                (t) => coversDate(t, ds) && (!t.time || spanDays(t) > 1)
              )}
              selId={selId}
              listOf={listOf}
              onSelect={onSelect}
              onCreateSlot={onCreateSlot}
            />
          ))}
        </div>

        {/* Scrollable 24-Hour Body */}
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
          <div
            className="relative grid"
            style={{
              gridTemplateColumns: `52px repeat(${dayCount}, minmax(0, 1fr))`,
              height: `${HOUR_H * 24}px`,
            }}
          >
            {/* Hours gutter */}
            <div className="relative border-r border-border/60">
              {Array.from({ length: 24 }, (_, h) =>
                h > 0 ? (
                  <span
                    key={h}
                    style={{ top: `${h * HOUR_H}px` }}
                    className="absolute right-2 -translate-y-1/2 text-[11px] text-muted-foreground tabular-nums"
                  >
                    {pad(h)}:00
                  </span>
                ) : null
              )}
            </div>

            {/* Day columns */}
            {days.map((ds) => (
              <DroppableHourColumn
                key={ds}
                ds={ds}
                isToday={ds === td}
                timed={layoutDay(
                  tasks.filter(
                    (t) => t.date === ds && Boolean(t.time) && spanDays(t) === 1
                  )
                )}
                selId={selId}
                resizing={resizing}
                listOf={listOf}
                onSelect={onSelect}
                onCreateSlot={onCreateSlot}
                onStartResize={(e, task) => {
                  if (e.button !== 0 || resizingRef.current) return;
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    (e.currentTarget as HTMLElement).setPointerCapture?.(
                      e.pointerId
                    );
                  } catch {
                    // ignore
                  }
                  document.documentElement.classList.add("is-resizing-y");
                  setResizing({
                    pointerId: e.pointerId,
                    task,
                    dur: task.dur || 60,
                    startY: e.clientY,
                  });
                }}
              />
            ))}
          </div>
        </div>

        <p className="hidden sm:block px-4 py-2 border-t border-border text-[12px] text-muted-foreground shrink-0">
          双击空白格新建 · 拖日程块改时间 · 拖底边改时长 · 左侧「待安排」可跨栏拖入
        </p>
      </Card>
    </div>
  );
}

/* ================= Agenda View ================= */

function AgendaList({
  range,
  onCreate,
  tasks,
  selId,
  listOf,
  onSelect,
}: {
  range: [string, string];
  onCreate: (ds: string) => void;
  tasks: Task[];
  selId: string | null;
  listOf: (id: string) => { emoji: string; name: string; pastel: string };
  onSelect: (id: string) => void;
}) {
  const td = todayISO();
  const anchor = parseISO(range[0]);
  const days = Array.from({ length: diffDays(range[1], range[0]) + 1 }, (_, i) => {
    const d = addDays(anchor, i);
    const ds = iso(d);
    const ts = tasks
      .filter((t) => coversDate(t, ds))
      .sort(
        (a, b) =>
          Number(a.done) - Number(b.done) ||
          (a.time || "99").localeCompare(b.time || "99") ||
          b.pri - a.pri
      );
    return { d, ds, ts };
  }).filter((g) => g.ts.length > 0 || g.ds === td);

  if (!days.some((day) => day.ts.length)) {
    return (
      <div className="min-h-0 flex-1 overflow-auto px-3 sm:px-6 pb-4">
        <Card className="mx-auto max-w-[780px] flex flex-col items-center gap-2 px-4 py-10 text-center">
          <h2 className="font-semibold text-foreground">这段时间没有日程</h2>
          <p className="text-sm text-muted-foreground">{rangeLabel(range)}</p>
          <Button variant="outline" className="mt-3 touch-target" onClick={() => onCreate(range[0])}>
            <Plus className="size-4" />
            为{mdLabel(range[0])}添加事项
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 pb-4">
      <div className="mx-auto max-w-[780px] space-y-5">
        {days.map(({ d, ds, ts }) => {
          const isToday = ds === td;
          const lu = lunar(d);
          const offset = diffDays(ds, td);
          const relative = offset >= -1 && offset <= 2;
          return (
            <section key={ds} className="space-y-2">
              <div className="flex items-center gap-2 px-1">
                <h2
                  className={cn(
                    "shrink-0 text-[15px] font-semibold",
                    isToday ? "text-primary" : "text-foreground"
                  )}
                >
                  {relative ? dayWord(ds) : mdLabel(ds)}
                </h2>
                <span className="flex min-w-0 flex-wrap gap-x-2 text-[12.5px] text-muted-foreground tabular-nums">
                  <span>{relative && `${mdLabel(ds)} · `}{WEEK_CN[d.getDay()]}</span>
                  {lu && <span>{lu.full}</span>}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="touch-target ml-auto shrink-0"
                  aria-label={`为${mdLabel(ds)}添加事项`}
                  aria-haspopup="dialog"
                  onClick={() => onCreate(ds)}
                >
                  <Plus className="size-4" />
                </Button>
              </div>
              {ts.length === 0 ? (
                <Card className="p-4 text-[13.5px] text-muted-foreground">
                  今天还没有排期任务。
                </Card>
              ) : (
                <CalendarTaskList tasks={ts} selId={selId} listOf={listOf} onSelect={onSelect} />
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function markerColor(pastel: string) {
  return `var(--marker-${pastel}, var(--primary))`;
}

function CalendarTaskList({
  tasks,
  selId,
  listOf,
  onSelect,
  showDate = false,
}: {
  tasks: Task[];
  selId: string | null;
  listOf: (id: string) => { name: string; emoji: string; pastel: string };
  onSelect: (id: string) => void;
  showDate?: boolean;
}) {
  const toggleTask = usePlannerStore((s) => s.toggleTask);
  return (
    <ul className="task-list space-y-2">
      {tasks.map((task) => {
        const list = listOf(task.list);
        const mark = calendarTaskMark(task);
        const title = task.title || "未命名任务";
        const isEvent = task.kind === "event";
        const multi = spanDays(task) > 1;
        const when = multi
          ? dateText(task.date, task.endDate, null, task.dur)
          : task.time || "全天";
        return (
          <li
            key={task.id}
            className={cn(
              "task-entry agenda-entry flex items-center rounded-[8px] bg-card shadow-[var(--shadow-card)]",
              selId === task.id && "ic-selected"
            )}
          >
            {!isEvent && (
              <TaskCheckbox
                className="touch-target size-11"
                checked={task.done}
                priority={task.pri}
                aria-label={`${task.done ? "标记为未完成" : "完成"}：${title}${showDate ? `，${mdLabel(task.date!)}` : ""}`}
                onCheckedChange={() => toggleTask(task.id)}
              />
            )}
            <button
              type="button"
              {...mark.hint}
              onClick={() => onSelect(task.id)}
              className={cn(
                "flex min-w-0 flex-1 items-center gap-2 rounded-[8px] py-3 text-left cursor-pointer",
                isEvent ? "pr-3" : "pr-1",
                task.done && "text-muted-foreground"
              )}
            >
              {task.anniversary ? <AnniversaryIcon kind={task.anniversaryKind} className="ml-3 mr-1 size-5" />
                : isEvent && <Bell className="ml-3 mr-1 size-5 shrink-0 text-primary" />}
              {showDate ? (
                <span className="flex w-[64px] shrink-0 flex-col items-center text-[13px] font-semibold tabular-nums">
                  {mdLabel(task.date!)}
                  <span className="text-[12px] text-muted-foreground font-normal">
                    {multi ? `${spanDays(task)} 天` : when}
                  </span>
                </span>
              ) : task.anniversary ? null : (
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-[5px] border", `pastel-${list.pastel}`)}>
                  {list.emoji}
                </span>
              )}
              <span
                className={cn("flex min-w-0 flex-1 flex-col gap-0.5", showDate && "border-l-[3px] pl-3")}
                style={showDate ? { borderColor: markerColor(list.pastel) } : undefined}
              >
                <span className={cn("text-[15px] font-medium leading-snug [overflow-wrap:anywhere]", mark.decoration)}>
                  {title}
                </span>
                <span className="text-[12.5px] text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
                  {task.anniversary ? `${anniversaryLabel(task.anniversaryKind)} · 每年${task.anniversary === "lunar" ? "农历" : "公历"}`
                    : <>{isEvent && "事件 · "}{list.name}{task.section && ` · ${task.section}`}</>}
                  {!isEvent && !showDate && !multi && ` · ${when}`}
                  {multi && (showDate ? ` · 至${mdLabel(task.endDate!)}` : ` · ${when}`)}
                </span>
              </span>
              {isEvent && !showDate && !multi && (
                <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">{when}</span>
              )}
            </button>
            {!isEvent && <TaskIgnoreButton task={task} />}
          </li>
        );
      })}
    </ul>
  );
}
