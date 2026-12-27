import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDroppable } from "@dnd-kit/core";
import { Bell, ChevronDown, ExternalLink, Filter, Plus } from "lucide-react";
import { AnniversaryIcon, anniversaryPastel } from "@/components/planner/AnniversaryIcon";
import { anniversaryLabel, projectAnniversaries } from "@/lib/anniversaries";
import { cn } from "@/lib/utils";
import { usePlannerStore } from "@/stores/plannerStore";
import {
  usePlannerDnd,
  type PlannerDropTargetData,
} from "@/components/planner/PlannerDndContext";
import {
  INBOX_LIST,
  PASTEL_ORDER,
  type PastelKey,
  type Task,
} from "@/types/domain";
import {
  WEEK_CN,
  addDays,
  addDaysISO,
  clamp,
  diffDays,
  effectiveEndDate,
  isMultiDay,
  iso,
  lunar,
  type LunarDate,
  mdLabel,
  parseISO,
  shiftTaskDays,
  spanDays,
  todayISO,
} from "@/lib/dates";
import {
  packTimelineLane,
  type PackedLane,
  type PlacedTimelineBar,
} from "@/lib/timeline-layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TaskCheckbox } from "@/components/ui/checkbox";
import { calendarTaskMark } from "./calendarTaskMark";
import { LunarLabel } from "./LunarLabel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ContourDrawing } from "@/components/contour/ContourDrawing";

const LANE_PAD_Y = 8;

interface SwimlaneDef {
  id: string;
  title: string;
  emoji: string;
  pastel: PastelKey;
  listId: string;
  section: string | null;
  tasks: Task[];
}

interface BarInteraction {
  pointerId: number;
  mode: "move" | "resize-start" | "resize-end";
  task: Task;
  originLaneId: string;
  targetLaneId: string;
  startX: number;
  startY: number;
  colW: number;
  deltaDays: number;
  moved: boolean;
}

interface CreateDragState {
  pointerId: number;
  laneId: string;
  anchorCol: number;
  curCol: number;
  colW: number;
  trackLeft: number;
  moved: boolean;
}

const SECTION_EMOJIS: Record<string, string> = {
  产品: "📋",
  设计: "🎨",
  开发: "👨‍💻",
  运营: "✨",
  测试: "✅",
  本周: "📌",
  排查: "🔍",
  学点新东西: "💡",
  单词: "🔤",
  听力: "🎧",
  阅读写作: "✍️",
  报名: "📝",
  跑步: "🏃",
  力量: "💪",
  作息: "🌙",
};

interface DayColDef {
  ds: string;
  d: Date;
  dow: string;
  num: number;
  lunar: LunarDate | null;
  isToday: boolean;
  isWeekend: boolean;
}

function DroppableTimelineLane({
  lane,
  packed,
  days,
  totalDays,
  todayColIdx,
  collapsed,
  scopedToList,
  barDrag,
  createDrag,
  selectedTaskId,
  onToggleCollapse,
  onQuickCreateInLane,
  onStartEmptyTrackPointerDown,
  onEmptyDoubleClick,
  onStartBarPointerDown,
  onSelectTask,
  onToggleTask,
  onKeyboardShiftBar,
  getBarVisualBounds,
}: {
  lane: SwimlaneDef;
  packed: PackedLane;
  days: DayColDef[];
  totalDays: number;
  todayColIdx: number;
  collapsed: boolean;
  scopedToList: boolean;
  barDrag: BarInteraction | null;
  createDrag: CreateDragState | null;
  selectedTaskId: string | null;
  onToggleCollapse: () => void;
  onQuickCreateInLane: () => void;
  onStartEmptyTrackPointerDown: (e: React.PointerEvent) => void;
  onEmptyDoubleClick: (e: React.MouseEvent) => void;
  onStartBarPointerDown: (
    e: React.PointerEvent,
    mode: "move" | "resize-start" | "resize-end",
    task: Task
  ) => void;
  onSelectTask: (id: string) => void;
  onToggleTask: (id: string) => void;
  onKeyboardShiftBar: (
    e: React.KeyboardEvent,
    task: Task
  ) => void;
  getBarVisualBounds: (bar: PlacedTimelineBar) => {
    startCol: number;
    colSpan: number;
    liveSpan: number;
    isDragging: boolean;
  };
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const { dragPointer } = usePlannerDnd();

  const resolveHoveredCol = (): number | null => {
    if (!dragPointer || !trackRef.current) return null;
    const rect = trackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return clamp(
      Math.floor((dragPointer.clientX - rect.left) / (rect.width / totalDays)),
      0,
      totalDays - 1
    );
  };

  const dropData: PlannerDropTargetData = {
    kind: "tl-lane",
    laneId: lane.id,
    laneTitle: lane.title,
    listId: lane.listId,
    section: lane.section,
    scopedToList,
    resolveDate: () => {
      const col = resolveHoveredCol() ?? (todayColIdx >= 0 ? todayColIdx : 0);
      return days[col]?.ds ?? days[0]?.ds ?? null;
    },
  };

  const { setNodeRef, isOver } = useDroppable({
    id: `tl-lane:${lane.id}`,
    data: dropData,
  });

  const hoveredCol = isOver ? resolveHoveredCol() : null;

  const laneHeight = collapsed
    ? "48px"
    : `max(60px, calc(${packed.rowCount} * var(--tl-row) + ${LANE_PAD_Y * 2}px))`;

  const isTargetDrop =
    (barDrag?.moved &&
      barDrag.mode === "move" &&
      barDrag.targetLaneId === lane.id &&
      barDrag.originLaneId !== lane.id) ||
    isOver;

  return (
    <div
      data-tl-lane={lane.id}
      className={cn(
        "flex transition-colors",
        isTargetDrop && "bg-[var(--pastel-mint)]/25"
      )}
      style={{ minHeight: laneHeight }}
    >
      {/* Sticky Left Swimlane Label */}
      <div className="sticky left-0 z-10 w-[var(--tl-label)] shrink-0 flex items-center sm:gap-2 px-1.5 sm:px-3 py-1 sm:py-2 bg-card border-r border-border group/lane">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={onToggleCollapse}
          title={lane.title}
          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer group max-sm:grid max-sm:grid-cols-[auto_1fr_auto] max-sm:gap-1 max-sm:min-h-11"
        >
          <span
            className={cn(
              "grid place-items-center size-[22px] sm:size-7 rounded-[5px] border-[1.2px] border-[var(--ic-ink)] text-[13px] sm:text-[14px] shrink-0",
              `pastel-${lane.pastel}`
            )}
          >
            {lane.emoji}
          </span>
          <span className="contents sm:block min-w-0 flex-1">
            <span className="max-sm:row-start-2 max-sm:col-span-full max-sm:line-clamp-2 sm:block sm:truncate text-[13.5px] font-semibold text-foreground leading-tight">
              {lane.title}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
              {packed.bars.length} 项
            </span>
          </span>
          <ChevronDown
            className={cn(
              "size-3.5 text-muted-foreground transition-transform shrink-0 opacity-60 group-hover:opacity-100",
              collapsed && "-rotate-90"
            )}
          />
        </button>

        <button
          type="button"
          aria-label={`在「${lane.title}」新建跨日任务`}
          title={`在「${lane.title}」新建跨日任务`}
          onClick={onQuickCreateInLane}
          className="hidden sm:grid h-6 w-6 place-items-center rounded-[5px] text-muted-foreground hover:bg-[var(--ic-hover)] hover:text-foreground cursor-pointer shrink-0 opacity-60 group-hover/lane:opacity-100"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Right Track Grid */}
      <div
        ref={(el) => {
          trackRef.current = el;
          setNodeRef(el);
        }}
        data-tl-track
        onPointerDown={(e) => !collapsed && onStartEmptyTrackPointerDown(e)}
        onDoubleClick={(e) => !collapsed && onEmptyDoubleClick(e)}
        className="relative flex-1 select-none cursor-crosshair"
      >
        {/* Day vertical grid columns */}
        <div
          className="absolute inset-0 grid pointer-events-none"
          style={{
            gridTemplateColumns: `repeat(${totalDays}, minmax(0, 1fr))`,
          }}
        >
          {days.map((day) => (
            <div
              key={day.ds}
              className={cn(
                "border-r border-border/60 last:border-r-0",
                day.isWeekend && !day.isToday && "bg-background/40"
              )}
            />
          ))}
        </div>

        {/* Vertical Today Indicator Line */}
        {todayColIdx >= 0 && (
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-[2px] bg-primary/70 pointer-events-none z-[5]"
            style={{
              left: `calc(${((todayColIdx + 0.5) / totalDays) * 100}% - 1px)`,
            }}
          />
        )}

        {/* Drag-to-Create Empty Range Preview */}
        {!collapsed &&
          createDrag &&
          createDrag.laneId === lane.id &&
          createDrag.moved && (
            <div
              className="absolute z-10 top-2 h-8 rounded-[6px] border-[1.5px] border-dashed border-primary bg-primary/12 flex items-center px-2.5 text-[12px] font-semibold text-foreground pointer-events-none tabular-nums"
              style={{
                left: `calc(${
                  (Math.min(createDrag.anchorCol, createDrag.curCol) / totalDays) *
                  100
                }% + 4px)`,
                width: `calc(${
                  ((Math.abs(createDrag.curCol - createDrag.anchorCol) + 1) /
                    totalDays) *
                  100
                }% - 8px)`,
              }}
            >
              新建跨日任务 ·{" "}
              {Math.abs(createDrag.curCol - createDrag.anchorCol) + 1} 天
            </div>
          )}

        {/* Cross-Pane @dnd-kit Drop Preview */}
        {hoveredCol !== null && (
          <div
            className="absolute z-10 top-2 bottom-2 rounded-[6px] border-[1.5px] border-dashed border-primary bg-primary/12 pointer-events-none"
            style={{
              left: `calc(${(hoveredCol / totalDays) * 100}% + 4px)`,
              width: `calc(${(1 / totalDays) * 100}% - 8px)`,
            }}
          />
        )}

        {/* Collapsed Summary */}
        {collapsed ? (
          <div className="sticky left-[var(--tl-label)] z-[6] flex w-fit items-center h-full px-3 text-[12px] text-muted-foreground">
            {packed.bars.length > 0
              ? `已折叠 ${packed.bars.length} 个排期任务`
              : "当前时间窗无任务"}
          </div>
        ) : (
          packed.bars.map((bar) => {
            const t = bar.task;
            const mark = calendarTaskMark(t);
            const selected = selectedTaskId === t.id;
            const bounds = getBarVisualBounds(bar);
            const hiddenInOrigin =
              barDrag?.moved &&
              barDrag.mode === "move" &&
              barDrag.task.id === t.id &&
              barDrag.targetLaneId !== lane.id;

            return (
              <div
                key={t.id}
                data-tl-bar
                role="button"
                {...mark.hint}
                tabIndex={0}
                aria-current={selected ? "true" : undefined}
                aria-label={`${t.title || "未命名任务"}，${mdLabel(t.date!)}${
                  bounds.liveSpan > 1 ? ` 起共 ${bounds.liveSpan} 天` : ""
                }${t.anniversary ? `，${anniversaryLabel(t.anniversaryKind)}` : "，按 Alt+左右方向键移动日期"}`}
                onPointerDown={t.anniversary ? undefined : (e) => onStartBarPointerDown(e, "move", t)}
                onClick={t.anniversary ? () => onSelectTask(t.id) : undefined}
                onKeyDown={(e) => {
                  if (!t.anniversary && e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
                    onKeyboardShiftBar(e, t);
                    return;
                  }
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectTask(t.id);
                  }
                }}
                className={cn(
                  "group absolute z-[6] flex items-center h-[calc(var(--tl-row)-6px)] border text-foreground transition-shadow cursor-grab active:cursor-grabbing touch-pan-y",
                  "max-sm:overflow-clip sm:px-2.5",
                  t.anniversary ? anniversaryPastel(t.anniversaryKind) : `pastel-${lane.pastel}`,
                  t.anniversary && "cursor-pointer active:cursor-pointer",
                  bar.clippedLeft ? "rounded-l-[2px]" : "rounded-l-[6px]",
                  bar.clippedRight ? "rounded-r-[2px]" : "rounded-r-[6px]",
                  selected &&
                    "border-[var(--ic-ink)] border-[1.5px] shadow-[var(--shadow-card)] z-[8]",
                  bounds.isDragging &&
                    "border-[var(--ic-ink)] border-[1.5px] shadow-[var(--shadow-float)] z-[12]",
                  hiddenInOrigin && "opacity-35",
                  t.done && "opacity-80"
                )}
                style={{
                  top: `calc(${LANE_PAD_Y + 3}px + ${bar.row} * var(--tl-row))`,
                  left: `calc(${(bounds.startCol / totalDays) * 100}% + 4px)`,
                  width: `calc(${(bounds.colSpan / totalDays) * 100}% - 8px)`,
                }}
              >
                {/* Left Resize Handle (handle-scoped touch-action: none) */}
                {!t.anniversary && !bar.clippedLeft && (
                  <span
                    data-tl-resize="start"
                    title="拖动调整开始日期"
                    onPointerDown={(e) =>
                      onStartBarPointerDown(e, "resize-start", t)
                    }
                    className="drag-handle absolute left-0 top-0 bottom-0 w-3 sm:w-2.5 !cursor-ew-resize flex items-center justify-center"
                  />
                )}

                <div
                  className="timeline-caption flex min-w-0 items-center gap-0.5 sm:gap-1.5 sm:w-full"
                  style={{
                    "--tl-start": bounds.startCol,
                    "--tl-end": bounds.startCol + bounds.colSpan,
                  } as React.CSSProperties}
                >
                  {t.anniversary ? <AnniversaryIcon kind={t.anniversaryKind} className="size-3.5" />
                    : t.kind === "event" ? <Bell aria-label="事件" className="size-3.5 shrink-0" /> : <TaskCheckbox
                    size="sm"
                    checked={t.done}
                    priority={t.pri}
                    aria-label={`完成：${t.title}`}
                    onCheckedChange={() => onToggleTask(t.id)}
                    className="w-5 h-10 shrink-0 sm:size-4"
                  />}

                  <span
                    className={cn(
                      "min-w-0 flex-1 max-sm:line-clamp-2 max-sm:text-balance max-sm:[overflow-wrap:anywhere] sm:truncate text-[13.5px] sm:text-[12.5px] leading-[17px]",
                      selected ? "font-semibold" : "font-medium",
                      t.done && "text-muted-foreground",
                      mark.decoration
                    )}
                  >
                    {bar.clippedLeft ? "← " : ""}
                    {t.title || "未命名任务"}
                    {bar.clippedRight ? " →" : ""}
                  </span>

                  {bounds.liveSpan >= 2 && bounds.colSpan >= 2 && (
                    <span className="timeline-duration shrink-0 rounded-[4px] bg-card/85 px-1.5 py-0.5 text-[11.5px] font-semibold text-foreground tabular-nums">
                      {bounds.liveSpan}天
                    </span>
                  )}
                </div>

                {/* Right Resize Handle (handle-scoped touch-action: none) */}
                {!t.anniversary && !bar.clippedRight && (
                  <span
                    data-tl-resize="end"
                    title="拖动调整结束日期"
                    onPointerDown={(e) =>
                      onStartBarPointerDown(e, "resize-end", t)
                    }
                    className="drag-handle absolute right-0 top-0 bottom-0 w-3 !cursor-ew-resize flex items-center justify-end pr-1"
                  >
                    <span className="h-3.5 w-[3px] rounded-[2px] bg-[var(--ic-ink)]/35 group-hover:bg-[var(--ic-ink)]/75 transition-colors" />
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function TimelineView({
  range,
  compact,
  scopeOverride,
  onScopeChange,
}: {
  range: [string, string];
  compact: boolean;
  scopeOverride?: string;
  onScopeChange?: (scope: string) => void;
}) {
  const navigate = useNavigate();
  const storedTasks = usePlannerStore((s) => s.tasks);
  const openTask = usePlannerStore((s) => s.openTask);
  const lists = usePlannerStore((s) => s.lists);
  const ui = usePlannerStore((s) => s.ui);
  const listOf = usePlannerStore((s) => s.listOf);
  const setUI = usePlannerStore((s) => s.setUI);
  const startTask = usePlannerStore((s) => s.startTask);
  const updateTask = usePlannerStore((s) => s.updateTask);
  const toggleTask = usePlannerStore((s) => s.toggleTask);

  const effectiveScope = scopeOverride || ui.tlScope;
  const [rangeStart, rangeEnd] = range;
  const tasks = useMemo(() => projectAnniversaries(storedTasks, rangeStart), [storedTasks, rangeStart]);
  const totalDays = diffDays(rangeEnd, rangeStart) + 1;
  const td = todayISO();

  const days = useMemo<DayColDef[]>(() => {
    const startD = parseISO(rangeStart);
    return Array.from({ length: totalDays }, (_, i) => {
      const d = addDays(startD, i);
      const ds = iso(d);
      return {
        ds,
        d,
        dow: WEEK_CN[d.getDay()],
        num: d.getDate(),
        lunar: lunar(d),
        isToday: ds === td,
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
      };
    });
  }, [rangeStart, totalDays, td]);

  const todayColIdx = useMemo(
    () => days.findIndex((x) => x.isToday),
    [days]
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const focusRequest = usePlannerStore((s) => s.calendarFocusRequest);
  const lastFocusRequest = useRef(focusRequest);

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const label = labelRef.current;
    if (!scroller || !label) return;
    const available = scroller.clientWidth - label.offsetWidth;
    const dayWidth = (scroller.scrollWidth - label.offsetWidth) / totalDays;
    // Two full columns fit on a phone. Keep the selected day on the left
    // so its tasks and the following day are both readable.
    const offset = compact && available < dayWidth * 2.5 ? 0 : (available - dayWidth) / 2;
    // A new scroll animation takes over a touch fling still snapping to a day.
    const animate = compact && lastFocusRequest.current !== focusRequest &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lastFocusRequest.current = focusRequest;
    scroller.scrollTo({
      left: diffDays(ui.calDate, rangeStart) * dayWidth - offset,
      behavior: animate ? "smooth" : "instant",
    });
  }, [ui.calDate, rangeStart, totalDays, focusRequest, compact]);

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || !compact) return;
    const syncOffset = () => {
      scroller.style.setProperty("--tl-scroll", `${scroller.scrollLeft}px`);
    };
    syncOffset();
    scroller.addEventListener("scroll", syncOffset, { passive: true });
    return () => scroller.removeEventListener("scroll", syncOffset);
  }, [compact]);

  const scopedList = useMemo(() => {
    if (effectiveScope === "all") return null;
    return lists.find((l) => l.id === effectiveScope) ?? null;
  }, [effectiveScope, lists]);

  const swimlanes = useMemo<SwimlaneDef[]>(() => {
    const baseTasks = tasks.filter((t) => {
      if (!t.date) return false;
      if (ui.tlOnlyMulti && !isMultiDay(t)) return false;
      return true;
    });

    if (!scopedList) {
      const listLanes: SwimlaneDef[] = lists.map((l) => ({
        id: `list:${l.id}`,
        title: l.name,
        emoji: l.emoji,
        pastel: l.pastel,
        listId: l.id,
        section: l.sections[0] ?? null,
        tasks: baseTasks.filter((t) => t.list === l.id),
      }));
      const inboxTasks = baseTasks.filter((t) => t.list === "inbox");
      if (inboxTasks.length > 0) {
        listLanes.push({
          id: "list:inbox",
          title: INBOX_LIST.name,
          emoji: INBOX_LIST.emoji,
          pastel: INBOX_LIST.pastel,
          listId: "inbox",
          section: null,
          tasks: inboxTasks,
        });
      }
      return listLanes;
    }

    const listTasks = baseTasks.filter((t) => t.list === scopedList.id);
    const secLanes: SwimlaneDef[] = scopedList.sections.map((sec, idx) => ({
      id: `sec:${scopedList.id}:${sec}`,
      title: sec,
      emoji: SECTION_EMOJIS[sec] || scopedList.emoji,
      pastel: PASTEL_ORDER[idx % PASTEL_ORDER.length],
      listId: scopedList.id,
      section: sec,
      tasks: listTasks.filter((t) => t.section === sec),
    }));
    const ungrouped = listTasks.filter(
      (t) => !t.section || !scopedList.sections.includes(t.section)
    );
    if (ungrouped.length > 0 || secLanes.length === 0) {
      secLanes.push({
        id: `sec:${scopedList.id}:__none__`,
        title: secLanes.length > 0 ? "未分组" : scopedList.name,
        emoji: scopedList.emoji,
        pastel: scopedList.pastel,
        listId: scopedList.id,
        section: null,
        tasks: ungrouped,
      });
    }
    return secLanes;
  }, [tasks, lists, ui.tlOnlyMulti, scopedList]);

  const packedLanes = useMemo(
    () =>
      swimlanes.map((lane) => ({
        lane,
        packed: packTimelineLane(lane.tasks, rangeStart, rangeEnd),
      })),
    [swimlanes, rangeStart, rangeEnd]
  );

  // Active single-pointer interaction states
  const [barDrag, setBarDrag] = useState<BarInteraction | null>(null);
  const barDragRef = useRef<BarInteraction | null>(null);
  barDragRef.current = barDrag;

  const [createDrag, setCreateDrag] = useState<CreateDragState | null>(null);
  const createDragRef = useRef<CreateDragState | null>(null);
  createDragRef.current = createDrag;

  const laneById = useCallbackRef(
    (id: string) => swimlanes.find((l) => l.id === id) ?? null
  );

  // Global single-pointer listeners for bar move / resize / empty-track drag-create
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const bd = barDragRef.current;
      if (bd) {
        if (e.pointerId !== bd.pointerId) return;
        const dx = e.clientX - bd.startX;
        const dy = e.clientY - bd.startY;
        const moved = bd.moved || Math.hypot(dx, dy) >= 5;
        if (!moved) return;

        const deltaDays = Math.round(dx / bd.colW);
        let targetLaneId = bd.targetLaneId;
        if (bd.mode === "move") {
          const hit = document
            .elementFromPoint(e.clientX, e.clientY)
            ?.closest<HTMLElement>("[data-tl-lane]");
          if (hit?.dataset.tlLane) targetLaneId = hit.dataset.tlLane;
        }
        setBarDrag({ ...bd, deltaDays, targetLaneId, moved: true });
        return;
      }

      const cd = createDragRef.current;
      if (cd) {
        if (e.pointerId !== cd.pointerId) return;
        const col = clamp(
          Math.floor((e.clientX - cd.trackLeft) / cd.colW),
          0,
          totalDays - 1
        );
        const moved = cd.moved || col !== cd.anchorCol;
        setCreateDrag({ ...cd, curCol: col, moved });
      }
    };

    const finishDrag = (commit: boolean, pointerId?: number) => {
      const bd = barDragRef.current;
      if (bd) {
        if (pointerId !== undefined && pointerId !== bd.pointerId) return;
        document.documentElement.classList.remove("is-dragging", "is-resizing-x");
        setBarDrag(null);
        if (!bd.moved) {
          setUI({ sel: bd.task.id });
          return;
        }
        if (!commit) return;

        const t = bd.task;
        const curStart = t.date!;
        const curEnd = effectiveEndDate(t)!;

        if (bd.mode === "move") {
          const shifted = shiftTaskDays(t, bd.deltaDays);
          const nextLane = laneById(bd.targetLaneId);
          const laneChanged =
            bd.targetLaneId !== bd.originLaneId && Boolean(nextLane);
          if (bd.deltaDays === 0 && !laneChanged) return;

          const patch: Partial<Task> = {
            date: shifted.date,
            endDate: shifted.endDate,
          };
          if (laneChanged && nextLane) {
            if (!scopedList) {
              patch.list = nextLane.listId;
              patch.section = listOf(nextLane.listId).sections[0] ?? null;
            } else {
              patch.section = nextLane.section;
            }
          }
          const span = spanDays({ date: shifted.date, endDate: shifted.endDate });
          const rangeLabel =
            span > 1 && shifted.date && shifted.endDate
              ? `${mdLabel(shifted.date)}–${mdLabel(shifted.endDate)}`
              : shifted.date
                ? mdLabel(shifted.date)
                : "";
          const laneNote = laneChanged && nextLane ? ` · ${nextLane.title}` : "";
          updateTask(t.id, patch, {
            toastMsg: `「${t.title}」移至 ${rangeLabel}${laneNote}`,
            withUndo: true,
          });
          return;
        }

        if (bd.mode === "resize-end") {
          const nextEnd = addDaysISO(curEnd, bd.deltaDays);
          const clampedEnd = nextEnd < curStart ? curStart : nextEnd;
          if (clampedEnd === curEnd) return;
          const nextSpan = diffDays(clampedEnd, curStart) + 1;
          updateTask(
            t.id,
            {
              endDate: clampedEnd > curStart ? clampedEnd : null,
              time: clampedEnd > curStart ? null : t.time,
            },
            {
              toastMsg: `「${t.title}」时长改为 ${nextSpan} 天`,
              withUndo: true,
            }
          );
          return;
        }

        if (bd.mode === "resize-start") {
          const nextStart = addDaysISO(curStart, bd.deltaDays);
          const clampedStart = nextStart > curEnd ? curEnd : nextStart;
          if (clampedStart === curStart) return;
          const nextSpan = diffDays(curEnd, clampedStart) + 1;
          updateTask(
            t.id,
            {
              date: clampedStart,
              endDate: curEnd > clampedStart ? curEnd : null,
              time: curEnd > clampedStart ? null : t.time,
            },
            {
              toastMsg: `「${t.title}」改为 ${mdLabel(clampedStart)} 起 · 共 ${nextSpan} 天`,
              withUndo: true,
            }
          );
        }
        return;
      }

      const cd = createDragRef.current;
      if (cd) {
        if (pointerId !== undefined && pointerId !== cd.pointerId) return;
        document.documentElement.classList.remove("is-dragging", "is-resizing-x");
        setCreateDrag(null);
        if (!commit || !cd.moved) return;
        const lane = laneById(cd.laneId);
        if (!lane) return;
        const c0 = Math.min(cd.anchorCol, cd.curCol);
        const c1 = Math.max(cd.anchorCol, cd.curCol);
        const startDate = days[c0]?.ds;
        const endDate = days[c1]?.ds;
        if (!startDate || !endDate) return;
        startTask({
          list: lane.listId,
          section: lane.section,
          date: startDate,
          endDate: endDate > startDate ? endDate : null,
        });
      }
    };

    const onPointerUp = (e: PointerEvent) => finishDrag(true, e.pointerId);
    const onPointerCancel = (e: PointerEvent) => finishDrag(false, e.pointerId);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && (barDragRef.current || createDragRef.current)) {
        e.preventDefault();
        finishDrag(false);
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [totalDays, days, scopedList, listOf, laneById, setUI, updateTask, startTask]);

  const startBarPointerDown = (
    e: React.PointerEvent,
    mode: "move" | "resize-start" | "resize-end",
    task: Task,
    laneId: string
  ) => {
    if (e.button !== 0 || barDragRef.current || createDragRef.current) return;
    if (
      mode === "move" &&
      (e.target as HTMLElement).closest('button[role="checkbox"], [data-tl-resize]')
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    const track = (e.currentTarget as HTMLElement).closest<HTMLElement>(
      "[data-tl-track]"
    );
    const colW = track ? track.getBoundingClientRect().width / totalDays : 112;
    document.documentElement.classList.add(
      mode === "move" ? "is-dragging" : "is-resizing-x"
    );
    setBarDrag({
      pointerId: e.pointerId,
      mode,
      task,
      originLaneId: laneId,
      targetLaneId: laneId,
      startX: e.clientX,
      startY: e.clientY,
      colW,
      deltaDays: 0,
      moved: false,
    });
  };

  const startEmptyTrackPointerDown = (
    e: React.PointerEvent,
    laneId: string
  ) => {
    if (e.button !== 0 || barDragRef.current || createDragRef.current) return;
    if ((e.target as HTMLElement).closest("[data-tl-bar]")) return;
    const track = e.currentTarget as HTMLElement;
    const rect = track.getBoundingClientRect();
    const colW = rect.width / totalDays;
    const col = clamp(
      Math.floor((e.clientX - rect.left) / colW),
      0,
      totalDays - 1
    );
    setCreateDrag({
      pointerId: e.pointerId,
      laneId,
      anchorCol: col,
      curCol: col,
      colW,
      trackLeft: rect.left,
      moved: false,
    });
  };

  const handleEmptyDoubleClick = (e: React.MouseEvent, lane: SwimlaneDef) => {
    if ((e.target as HTMLElement).closest("[data-tl-bar]")) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const col = clamp(
      Math.floor((e.clientX - rect.left) / (rect.width / totalDays)),
      0,
      totalDays - 1
    );
    const ds = days[col]?.ds;
    if (!ds) return;
    startTask({
      list: lane.listId,
      section: lane.section,
      date: ds,
      endDate: addDaysISO(ds, 1),
    });
  };

  const handleKeyboardShiftBar = (e: React.KeyboardEvent, task: Task) => {
    if (!task.date) return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    if (e.shiftKey) {
      const curEnd = effectiveEndDate(task)!;
      const nextEnd = addDaysISO(curEnd, dir);
      const clampedEnd = nextEnd < task.date ? task.date : nextEnd;
      if (clampedEnd === curEnd) return;
      const nextSpan = diffDays(clampedEnd, task.date) + 1;
      updateTask(
        task.id,
        {
          endDate: clampedEnd > task.date ? clampedEnd : null,
          time: clampedEnd > task.date ? null : task.time,
        },
        { toastMsg: `「${task.title}」时长改为 ${nextSpan} 天`, withUndo: true }
      );
      return;
    }
    const shifted = shiftTaskDays(task, dir);
    const span = spanDays(shifted);
    const label =
      span > 1 && shifted.date && shifted.endDate
        ? `${mdLabel(shifted.date)}–${mdLabel(shifted.endDate)}`
        : shifted.date
          ? mdLabel(shifted.date)
          : "";
    updateTask(task.id, shifted, {
      toastMsg: `「${task.title}」移至 ${label}`,
      withUndo: true,
    });
  };

  const getBarVisualBounds = (bar: PlacedTimelineBar) => {
    if (!barDrag || !barDrag.moved || barDrag.task.id !== bar.task.id) {
      return {
        startCol: bar.startCol,
        colSpan: bar.colSpan,
        liveSpan: bar.totalSpan,
        isDragging: false,
      };
    }
    const curStart = bar.task.date!;
    const curEnd = effectiveEndDate(bar.task)!;
    let nextStart = curStart;
    let nextEnd = curEnd;
    if (barDrag.mode === "move") {
      nextStart = addDaysISO(curStart, barDrag.deltaDays);
      nextEnd = addDaysISO(curEnd, barDrag.deltaDays);
    } else if (barDrag.mode === "resize-end") {
      const candidate = addDaysISO(curEnd, barDrag.deltaDays);
      nextEnd = candidate < curStart ? curStart : candidate;
    } else if (barDrag.mode === "resize-start") {
      const candidate = addDaysISO(curStart, barDrag.deltaDays);
      nextStart = candidate > curEnd ? curEnd : candidate;
    }
    const startCol = clamp(diffDays(nextStart, rangeStart), 0, totalDays - 1);
    const endCol = clamp(diffDays(nextEnd, rangeStart), 0, totalDays - 1);
    return {
      startCol,
      colSpan: Math.max(1, endCol - startCol + 1),
      liveSpan: Math.max(1, diffDays(nextEnd, nextStart) + 1),
      isDragging: true,
    };
  };

  const totalVisibleTasks = packedLanes.reduce(
    (sum, item) => sum + item.packed.bars.length,
    0
  );

  const openListButton = scopedList && (
    <Button
      variant="ghost"
      size="sm"
      aria-label={`打开「${scopedList.name}」清单`}
      className="touch-target max-sm:gap-1 max-sm:px-0 max-sm:text-xs"
      onClick={() => {
        setUI({ module: "tasks", view: `list:${scopedList.id}` });
        navigate(`/tasks?view=${encodeURIComponent(`list:${scopedList.id}`)}`);
      }}
    >
      <ExternalLink className="size-3.5" />
      {compact ? "打开清单" : `打开「${scopedList.name}」清单`}
    </Button>
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 px-3 sm:px-6 pb-3">
      {/* Timeline Sub-Toolbar */}
      <div className="flex sm:flex-wrap items-center gap-1.5 sm:gap-2.5 shrink-0">
        <Select
          value={effectiveScope}
          onValueChange={(val) => {
            setUI({ tlScope: val });
            onScopeChange?.(val);
          }}
        >
          <SelectTrigger aria-label="泳道维度" className="touch-target min-w-0 max-sm:flex-1 max-sm:gap-1 max-sm:px-2 sm:min-w-[186px]">
            <SelectValue>{compact ? scopedList?.name || "全部清单" : undefined}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部清单（按清单分泳道）</SelectItem>
            <SelectSeparator />
            {lists.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.emoji} {l.name}（按分组分泳道）
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <button
          type="button"
          aria-pressed={ui.tlOnlyMulti}
          onClick={() => setUI({ tlOnlyMulti: !ui.tlOnlyMulti })}
          className={cn(
            "touch-target shrink-0 inline-flex items-center gap-1.5 h-8 rounded-[6px] px-2 sm:px-3 text-[13px] transition-shadow cursor-pointer",
            ui.tlOnlyMulti
              ? "bg-[var(--pastel-mint)] text-foreground font-semibold shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
              : "bg-card text-muted-foreground font-medium shadow-[var(--shadow-card)] hover:text-foreground"
          )}
        >
          <Filter className="size-3.5 max-[360px]:hidden" />
          <span>仅看跨日</span>
        </button>

        {!compact && openListButton}

        <span className="ml-auto hidden xl:inline text-[12px] text-muted-foreground">
          拖横条平移或跨泳道 · 拖左右边缘改天数 · Alt+方向键微调日期
        </span>
      </div>

      {/* Main Swimlane Board Card */}
      <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div
          ref={scrollRef}
          role="region"
          aria-label="跨日任务时间线泳道"
          tabIndex={0}
          className="timeline-scroll flex-1 min-h-0 overflow-auto focus:outline-none"
        >
          <div style={{ minWidth: `calc(var(--tl-label) + ${totalDays} * var(--tl-day))` }}>
            {/* Sticky Date Header Row */}
            <div className="sticky top-0 z-20 flex border-b border-border bg-card">
              <div
                ref={labelRef}
                className="sticky left-0 z-30 w-[var(--tl-label)] shrink-0 flex max-sm:flex-col items-center justify-center sm:justify-between sm:px-3.5 bg-card border-r border-border text-[12px] font-semibold text-muted-foreground"
              >
                {compact && scopedList ? openListButton : (
                  <>
                    <span>{compact ? `清单 · ${totalVisibleTasks} 项` : scopedList ? `${scopedList.emoji} 分组泳道` : "清单泳道"}</span>
                    <span className="tabular-nums font-normal">{compact ? "左右滑动" : `${totalVisibleTasks} 项`}</span>
                  </>
                )}
              </div>
              <div
                className="flex-1 grid"
                style={{
                  gridTemplateColumns: `repeat(${totalDays}, minmax(0, 1fr))`,
                }}
              >
                {days.map((day) => (
                  <div
                    key={day.ds}
                    data-date={day.ds}
                    title={day.lunar?.full}
                    className={cn(
                      "flex sm:flex-col max-sm:snap-start max-sm:flex-wrap max-sm:gap-x-1 items-center justify-center py-2 px-1 border-r border-border/60 last:border-r-0",
                      day.isWeekend && !day.isToday && "bg-background/55",
                      day.isToday && "bg-[var(--pastel-mint)]/55"
                    )}
                  >
                    <span
                      className={cn(
                        "text-[13px] sm:text-[11.5px] leading-tight",
                        day.isToday
                          ? "font-semibold text-foreground"
                          : "text-muted-foreground"
                      )}
                    >
                      {compact && day.isToday ? "今天" : day.dow}
                    </span>
                    <span
                      className={cn(
                        "sm:mt-0.5 inline-flex items-center justify-center h-7 sm:h-6 min-w-[26px] px-1.5 rounded-[5px] text-[15px] sm:text-[13.5px] tabular-nums",
                        day.isToday
                          ? "bg-primary text-primary-foreground font-bold"
                          : "font-semibold text-foreground"
                      )}
                    >
                      {compact ? `${day.d.getMonth() + 1}/${day.num}` : day.num}
                    </span>
                    <LunarLabel value={day.lunar} className="mt-0.5 text-center max-sm:basis-full" />
                  </div>
                ))}
              </div>
            </div>

            {/* Swimlanes */}
            <div className="divide-y divide-border">
              {packedLanes.map(({ lane, packed }) => {
                const collapseKey = `tl:${lane.id}`;
                const collapsed = Boolean(ui.collapsed[collapseKey]);
                return (
                  <DroppableTimelineLane
                    key={lane.id}
                    lane={lane}
                    packed={packed}
                    days={days}
                    totalDays={totalDays}
                    todayColIdx={todayColIdx}
                    collapsed={collapsed}
                    scopedToList={Boolean(scopedList)}
                    barDrag={barDrag}
                    createDrag={createDrag}
                    selectedTaskId={ui.sel}
                    onToggleCollapse={() =>
                      setUI((prev) => ({
                        collapsed: {
                          ...prev.collapsed,
                          [collapseKey]: !collapsed,
                        },
                      }))
                    }
                    onQuickCreateInLane={() => {
                      const start = days[todayColIdx >= 0 ? todayColIdx : 0].ds;
                      startTask({
                        list: lane.listId,
                        section: lane.section,
                        date: start,
                        endDate: addDaysISO(start, 1),
                      });
                    }}
                    onStartEmptyTrackPointerDown={(e) =>
                      startEmptyTrackPointerDown(e, lane.id)
                    }
                    onEmptyDoubleClick={(e) => handleEmptyDoubleClick(e, lane)}
                    onStartBarPointerDown={(e, mode, task) =>
                      startBarPointerDown(e, mode, task, lane.id)
                    }
                    onSelectTask={openTask}
                    onToggleTask={(id) => toggleTask(id)}
                    onKeyboardShiftBar={handleKeyboardShiftBar}
                    getBarVisualBounds={getBarVisualBounds}
                  />
                );
              })}
            </div>

            {totalVisibleTasks === 0 && (
              <div className="sticky left-0 flex w-[100cqw] flex-col items-center justify-center py-6 px-4 text-center">
                <ContourDrawing
                  variant="timeline"
                  className="h-[104px] w-[156px] mb-2"
                />
                <p className="text-[14px] font-medium text-foreground">
                  这段时间还没有符合条件的任务
                </p>
                <p className="mt-1 text-[12.5px] text-muted-foreground">
                  {ui.tlOnlyMulti ? "关闭「仅看跨日」可查看单日任务。" : "点上方加号新建任务，或切换日期查看其他安排。"}
                </p>
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

function useCallbackRef<T extends (...args: never[]) => unknown>(fn: T): T {
  const ref = useRef(fn);
  ref.current = fn;
  return React.useCallback(((...args: never[]) => ref.current(...args)) as T, []);
}
