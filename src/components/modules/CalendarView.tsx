import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Menu, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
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
  lunarShort,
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
import { SegmentedControl } from "@/components/ui/segmented";
import { ScreenTitle } from "@/components/ui/screen-title";
import { TimelineView } from "@/components/modules/TimelineView";

const HOUR_H = 48;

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

export function CalendarView() {
  const {
    data,
    visibleCalRange,
    listOf,
    setUI,
    setMobileDrawerOpen,
    createTask,
    updateTask,
  } = useAppStore();

  const view = data.ui.calView;
  const anchor = parseISO(data.ui.calDate);
  const td = todayISO();

  const shiftCal = (dir: -1 | 1) => {
    if (view === "month") {
      setUI({ calDate: iso(new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1)) });
    } else if (view === "week") {
      setUI({ calDate: iso(addDays(anchor, dir * 7)) });
    } else if (view === "days3") {
      setUI({ calDate: iso(addDays(anchor, dir * 3)) });
    } else if (view === "timeline") {
      setUI({ calDate: iso(addDays(anchor, dir * data.ui.tlSpan)) });
    } else {
      setUI({ calDate: iso(addDays(anchor, dir * 14)) });
    }
  };

  const titleParts = useMemo(() => {
    if (view === "timeline") {
      const [s, e] = visibleCalRange;
      return {
        bold: "时间线",
        light: ` ${mdLabel(s)}–${mdLabel(e)}`,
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
      light: view === "agenda" ? " 日程" : "",
    };
  }, [view, anchor, visibleCalRange]);

  const quickNewCalTask = () => {
    const t = createTask({
      title: "",
      date: data.ui.calDate,
      endDate: view === "timeline" ? iso(addDays(parseISO(data.ui.calDate), 1)) : null,
      list: view === "timeline" && data.ui.tlScope !== "all" ? data.ui.tlScope : "inbox",
    });
    setUI({ sel: t.id });
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Shared Calendar Header */}
      <header className="flex flex-wrap items-center gap-3 px-4 sm:px-6 pt-5 pb-3.5 shrink-0">
        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          aria-label="打开迷你日历与待安排"
          onClick={() => setMobileDrawerOpen(true)}
        >
          <Menu className="h-5 w-5" />
        </Button>

        <ScreenTitle bold={titleParts.bold} light={titleParts.light} />

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <SegmentedControl<CalendarViewMode>
            ariaLabel="日历视图"
            size="sm"
            value={view}
            onChange={(val) => setUI({ calView: val })}
            options={[
              { value: "month", label: "月" },
              { value: "week", label: "周", className: "hidden sm:inline-flex" },
              { value: "days3", label: "3 日" },
              { value: "timeline", label: "时间线" },
              { value: "agenda", label: "日程" },
            ]}
          />

          <div className="inline-flex items-center gap-1 rounded-[6px] bg-card p-0.5 shadow-[var(--shadow-card)]">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="上一段"
              title="上一段（←）"
              onClick={() => shiftCal(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <button
              type="button"
              title="回到今天（T）"
              onClick={() => setUI({ calDate: td })}
              className="h-7 px-2.5 rounded-[5px] text-[13px] font-medium text-foreground hover:bg-[var(--ic-hover)] cursor-pointer"
            >
              今天
            </button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="下一段"
              title="下一段（→）"
              onClick={() => shiftCal(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Button size="sm" onClick={quickNewCalTask} className="hidden sm:inline-flex">
            <Plus className="h-4 w-4" />
            <span>新建</span>
          </Button>
        </div>
      </header>

      {/* Active Calendar View Body */}
      {view === "timeline" && <TimelineView />}
      {view === "month" && (
        <MonthGrid
          anchor={anchor}
          tasks={data.tasks}
          selId={data.ui.sel}
          listOf={listOf}
          onSelect={(id) => setUI({ sel: id })}
          onGotoDay={(ds) => setUI({ calDate: ds, calView: "days3" })}
          onCreateOnDay={(ds) => {
            const t = createTask({ title: "", date: ds });
            setUI({ sel: t.id });
          }}
          onDropTask={(taskId, ds) => {
            const existing = data.tasks.find((t) => t.id === taskId);
            const span = existing && existing.date ? spanDays(existing) : 1;
            const nextEnd = span > 1 ? iso(addDays(parseISO(ds), span - 1)) : null;
            updateTask(
              taskId,
              { date: ds, endDate: nextEnd },
              `改到 ${dateText(ds, nextEnd, existing?.time ?? null, existing?.dur ?? 60)}`,
              true
            );
          }}
        />
      )}
      {(view === "week" || view === "days3") && (
        <WeekTimeGrid
          anchor={anchor}
          dayCount={view === "week" ? 7 : 3}
          tasks={data.tasks}
          selId={data.ui.sel}
          listOf={listOf}
          onSelect={(id) => setUI({ sel: id })}
          onCreateSlot={(ds, time) => {
            const t = createTask({ title: "", date: ds, time, dur: 60 });
            setUI({ sel: t.id });
          }}
          onUpdateTask={updateTask}
        />
      )}
      {view === "agenda" && (
        <AgendaList
          anchor={anchor}
          tasks={data.tasks}
          selId={data.ui.sel}
          listOf={listOf}
          onSelect={(id) => setUI({ sel: id })}
        />
      )}
    </div>
  );
}

/* ================= Month View ================= */

function MonthGrid({
  anchor,
  tasks,
  selId,
  listOf,
  onSelect,
  onGotoDay,
  onCreateOnDay,
  onDropTask,
}: {
  anchor: Date;
  tasks: Task[];
  selId: string | null;
  listOf: (id: string) => { emoji: string; name: string; pastel: string };
  onSelect: (id: string) => void;
  onGotoDay: (ds: string) => void;
  onCreateOnDay: (ds: string) => void;
  onDropTask: (taskId: string, ds: string) => void;
}) {
  const [dragDay, setDragDay] = useState<string | null>(null);
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const dim = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const rows = Math.ceil((((first.getDay() + 6) % 7) + dim) / 7);
  const start = startOfWeek(first);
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

  return (
    <div className="flex-1 min-h-0 flex flex-col px-4 sm:px-6 pb-4">
      <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="grid grid-cols-7 border-b border-border py-2 text-[12px] font-medium text-muted-foreground">
          {WEEK_MON_FIRST.map((w) => (
            <span key={w} className="px-2.5">
              周{w}
            </span>
          ))}
        </div>
        <div
          className="flex-1 min-h-0 grid grid-cols-7 overflow-y-auto"
          style={{ gridTemplateRows: `repeat(${rows}, minmax(88px, 1fr))` }}
        >
          {cells.map(({ day, ds, lu, dayTasks }) => {
            const isOther = day.getMonth() !== anchor.getMonth();
            const isToday = ds === td;
            const shown = dayTasks.slice(0, 3);
            const more = dayTasks.length - shown.length;

            return (
              <div
                key={ds}
                onDoubleClick={(e) => {
                  if (!(e.target as HTMLElement).closest("button")) onCreateOnDay(ds);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragDay(ds);
                }}
                onDragLeave={() => setDragDay((prev) => (prev === ds ? null : prev))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragDay(null);
                  const taskId = e.dataTransfer.getData("text/task-id");
                  if (taskId) onDropTask(taskId, ds);
                }}
                className={cn(
                  "min-w-0 flex flex-col gap-1 p-1.5 border-r border-b border-border/70 transition-colors",
                  isOther && "bg-background/60",
                  dragDay === ds && "drop-highlight"
                )}
              >
                <div className="flex items-center gap-1.5 px-0.5">
                  <button
                    type="button"
                    onClick={() => onGotoDay(ds)}
                    className={cn(
                      "h-6 min-w-[24px] px-1 rounded-[5px] text-[12.5px] font-semibold tabular-nums cursor-pointer",
                      isToday
                        ? "bg-primary text-primary-foreground"
                        : isOther
                          ? "text-[var(--ic-tertiary)] font-normal hover:bg-[var(--ic-hover)]"
                          : "text-foreground hover:bg-[var(--ic-hover)]"
                    )}
                  >
                    {day.getDate()}
                  </button>
                  {lu && (
                    <span
                      className={cn(
                        "hidden sm:inline text-[11px] truncate",
                        lu.day === "初一"
                          ? "text-primary font-medium"
                          : "text-[var(--ic-tertiary)]"
                      )}
                    >
                      {lunarShort(day)}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-0.5 min-w-0">
                  {shown.map((t) => {
                    const list = listOf(t.list);
                    const end = effectiveEndDate(t)!;
                    const multi = end > t.date!;
                    const isStart = t.date === ds;
                    const isEnd = end === ds;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/task-id", t.id);
                        }}
                        onClick={() => onSelect(t.id)}
                        className={cn(
                          "flex items-center gap-1 h-[20px] px-1.5 text-[11.5px] text-left text-foreground truncate cursor-pointer transition-shadow",
                          `pastel-${list.pastel}`,
                          multi
                            ? cn(
                                isStart && "rounded-l-[4px]",
                                isEnd && "rounded-r-[4px]",
                                !isStart && !isEnd && "rounded-none"
                              )
                            : "rounded-[4px]",
                          selId === t.id && "ic-selected font-semibold",
                          t.done && "opacity-45 line-through"
                        )}
                      >
                        {t.time && (
                          <span className="hidden sm:inline opacity-70 tabular-nums shrink-0">
                            {t.time}
                          </span>
                        )}
                        <span className="truncate">{t.title || "未命名任务"}</span>
                      </button>
                    );
                  })}
                  {more > 0 && (
                    <button
                      type="button"
                      onClick={() => onGotoDay(ds)}
                      className="px-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      还有 {more} 件
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

/* ================= Week / 3-Day Hourly Time Grid ================= */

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
  onUpdateTask: (id: string, patch: Partial<Task>, msg?: string, undo?: boolean) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [slotPreview, setSlotPreview] = useState<{ ds: string; min: number; dur: number } | null>(null);
  const [resizing, setResizing] = useState<{ task: Task; dur: number; startY: number } | null>(null);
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
      if (!r) return;
      const startMin = toMin(r.task.time!);
      const deltaMin = Math.round(((e.clientY - r.startY) / HOUR_H) * 60 / 15) * 15;
      const nextDur = clamp((r.task.dur || 60) + deltaMin, 15, 24 * 60 - startMin);
      setResizing({ ...r, dur: nextDur });
    };
    const onUp = () => {
      const r = resizingRef.current;
      if (!r) return;
      document.documentElement.classList.remove("is-resizing-y");
      setResizing(null);
      if (r.dur !== r.task.dur) {
        onUpdateTask(r.task.id, { dur: r.dur }, `时长改为 ${durText(r.dur)}`, true);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [onUpdateTask]);

  return (
    <div className="flex-1 min-h-0 flex flex-col px-4 sm:px-6 pb-4">
      <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Header Days */}
        <div
          className="grid border-b border-border shrink-0"
          style={{ gridTemplateColumns: `52px repeat(${dayCount}, minmax(0, 1fr))` }}
        >
          <div className="border-r border-border/60" />
          {days.map((ds) => {
            const dd = parseISO(ds);
            const isToday = ds === td;
            return (
              <div
                key={ds}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-2 border-r border-border/60 last:border-r-0",
                  isToday && "bg-[var(--pastel-mint)]/45"
                )}
              >
                <span
                  className={cn(
                    "text-[12px]",
                    isToday ? "text-primary font-semibold" : "text-muted-foreground"
                  )}
                >
                  {WEEK_CN[dd.getDay()]}
                </span>
                <span
                  className={cn(
                    "inline-grid place-items-center h-6 min-w-[24px] px-1 rounded-[5px] text-[14px] font-semibold tabular-nums",
                    isToday ? "bg-primary text-primary-foreground" : "text-foreground"
                  )}
                >
                  {dd.getDate()}
                </span>
                <span className="hidden lg:inline text-[11px] text-[var(--ic-tertiary)]">
                  {lunarShort(dd)}
                </span>
              </div>
            );
          })}
        </div>

        {/* All-day & Multi-day Strip */}
        <div
          className="grid border-b border-border shrink-0 min-h-[34px]"
          style={{ gridTemplateColumns: `52px repeat(${dayCount}, minmax(0, 1fr))` }}
        >
          <div className="flex items-center justify-end pr-2 text-[11px] text-muted-foreground border-r border-border/60">
            全天
          </div>
          {days.map((ds) => {
            const alldayTasks = tasks.filter(
              (t) => coversDate(t, ds) && (!t.time || spanDays(t) > 1)
            );
            return (
              <div
                key={ds}
                onDoubleClick={() => onCreateSlot(ds, null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId = e.dataTransfer.getData("text/task-id");
                  if (taskId) {
                    onUpdateTask(
                      taskId,
                      { date: ds, time: null },
                      `改到 ${dayWord(ds)}（全天）`,
                      true
                    );
                  }
                }}
                className="flex flex-col gap-1 p-1 max-h-[82px] overflow-y-auto border-r border-border/60 last:border-r-0"
              >
                {alldayTasks.map((t) => {
                  const list = listOf(t.list);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelect(t.id)}
                      className={cn(
                        "h-[20px] px-1.5 rounded-[4px] text-[11.5px] text-left truncate text-foreground cursor-pointer",
                        `pastel-${list.pastel}`,
                        selId === t.id && "ic-selected font-semibold",
                        t.done && "opacity-45 line-through"
                      )}
                    >
                      {t.title}
                    </button>
                  );
                })}
              </div>
            );
          })}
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
            {days.map((ds) => {
              const timed = layoutDay(
                tasks.filter((t) => t.date === ds && Boolean(t.time) && spanDays(t) === 1)
              );
              const isToday = ds === td;
              return (
                <div
                  key={ds}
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
                  onDragOver={(e) => {
                    e.preventDefault();
                    const rect = e.currentTarget.getBoundingClientRect();
                    const min = clamp(
                      Math.round((((e.clientY - rect.top) / HOUR_H) * 60) / 15) * 15,
                      0,
                      1425
                    );
                    setSlotPreview({ ds, min, dur: 60 });
                  }}
                  onDragLeave={() =>
                    setSlotPreview((prev) => (prev?.ds === ds ? null : prev))
                  }
                  onDrop={(e) => {
                    e.preventDefault();
                    const p = slotPreview;
                    setSlotPreview(null);
                    const taskId = e.dataTransfer.getData("text/task-id");
                    if (!taskId) return;
                    const min = p?.ds === ds ? p.min : 9 * 60;
                    const time = fromMin(min);
                    onUpdateTask(
                      taskId,
                      { date: ds, endDate: null, time },
                      `安排在 ${dayWord(ds)} ${time}`,
                      true
                    );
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
                      className="absolute left-0 right-0 z-10 border-t-2 border-primary pointer-events-none"
                    >
                      <span className="absolute -left-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                    </div>
                  )}

                  {slotPreview && slotPreview.ds === ds && (
                    <div
                      style={{
                        top: `${(slotPreview.min * HOUR_H) / 60}px`,
                        height: `${Math.max(20, (slotPreview.dur * HOUR_H) / 60 - 2)}px`,
                      }}
                      className="absolute left-1 right-1 z-20 rounded-[6px] border-[1.5px] border-dashed border-primary bg-primary/12 px-1.5 py-0.5 text-[11px] font-semibold text-foreground pointer-events-none tabular-nums"
                    >
                      {fromMin(slotPreview.min)}–{endText(slotPreview.min + slotPreview.dur)}
                    </div>
                  )}

                  {timed.map(({ task, startMin, endMin, col, cols }) => {
                    const list = listOf(task.list);
                    const liveDur =
                      resizing?.task.id === task.id ? resizing.dur : endMin - startMin;
                    const liveEnd = Math.min(24 * 60, startMin + liveDur);
                    const selected = selId === task.id;
                    return (
                      <div
                        key={task.id}
                        data-ev
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/task-id", task.id);
                        }}
                        onClick={() => onSelect(task.id)}
                        style={{
                          top: `${(startMin * HOUR_H) / 60}px`,
                          height: `${Math.max(22, (liveDur * HOUR_H) / 60 - 2)}px`,
                          left: `calc(${((col / cols) * 100).toFixed(2)}% + 2px)`,
                          width: `calc(${(100 / cols).toFixed(2)}% - 4px)`,
                        }}
                        className={cn(
                          "absolute z-[5] overflow-hidden rounded-[6px] border px-2 py-1 text-[12px] leading-tight cursor-grab active:cursor-grabbing",
                          `pastel-${list.pastel}`,
                          selected && "ic-selected border-transparent z-[8]",
                          task.done && "opacity-50 line-through"
                        )}
                      >
                        <div className="font-semibold text-foreground truncate">
                          {task.title}
                        </div>
                        {liveDur > 30 && (
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            {task.time}–{endText(liveEnd)}
                          </div>
                        )}
                        <div
                          title="拖动底边调整时长"
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            document.documentElement.classList.add("is-resizing-y");
                            setResizing({
                              task,
                              dur: task.dur || 60,
                              startY: e.clientY,
                            });
                          }}
                          className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        <p className="hidden sm:block px-4 py-2 border-t border-border text-[12px] text-muted-foreground shrink-0">
          双击空白格新建 · 拖日程块改时间 · 拖底边改时长 · 左侧「待安排」可直接拖入
        </p>
      </Card>
    </div>
  );
}

/* ================= Agenda View ================= */

function AgendaList({
  anchor,
  tasks,
  selId,
  listOf,
  onSelect,
}: {
  anchor: Date;
  tasks: Task[];
  selId: string | null;
  listOf: (id: string) => { emoji: string; name: string; pastel: string };
  onSelect: (id: string) => void;
}) {
  const td = todayISO();
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(anchor, i);
    const ds = iso(d);
    const items = tasks
      .filter((t) => coversDate(t, ds))
      .sort(
        (a, b) =>
          (a.time ? 1 : 0) - (b.time ? 1 : 0) ||
          (a.time || "").localeCompare(b.time || "")
      );
    return { d, ds, items };
  }).filter((x) => x.items.length > 0);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-20">
      <div className="max-w-[820px] space-y-4">
        {days.length === 0 ? (
          <Card className="p-8 text-center text-[14px] text-muted-foreground">
            接下来两周没有安排。
          </Card>
        ) : (
          days.map(({ d, ds, items }) => {
            const isToday = ds === td;
            return (
              <Card key={ds} className="p-4 sm:p-5">
                <div className="grid grid-cols-1 sm:grid-cols-[100px_1fr] gap-3">
                  <div className="flex sm:flex-col items-baseline gap-2">
                    <span
                      className={cn(
                        "text-[26px] font-bold leading-none tabular-nums",
                        isToday ? "text-primary" : "text-foreground"
                      )}
                    >
                      {d.getDate()}
                    </span>
                    <span className="text-[13px] text-muted-foreground">
                      {d.getMonth() + 1}月 · {WEEK_CN[d.getDay()]}
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {items.map((t) => {
                      const list = listOf(t.list);
                      const span = spanDays(t);
                      const dayIndex = t.date ? diffDays(ds, t.date) + 1 : 1;
                      return (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => onSelect(t.id)}
                            className={cn(
                              "w-full flex items-center gap-3 rounded-[6px] px-3 py-2.5 text-left transition-shadow cursor-pointer",
                              `pastel-${list.pastel}`,
                              selId === t.id && "ic-selected",
                              t.done && "opacity-55 line-through"
                            )}
                          >
                            <span className="text-[12px] font-medium text-muted-foreground tabular-nums w-16 shrink-0">
                              {t.time || (span > 1 ? `第${dayIndex}/${span}天` : "全天")}
                            </span>
                            <span className="min-w-0 flex-1 font-medium text-[14px] text-foreground truncate">
                              {t.title}
                            </span>
                            <span className="text-[12px] text-muted-foreground shrink-0">
                              {list.emoji} {list.name}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
