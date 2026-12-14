import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ExternalLink, Filter, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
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
  lunarShort,
  mdLabel,
  parseISO,
  shiftTaskDays,
  spanDays,
  todayISO,
} from "@/lib/dates";
import { packTimelineLane, type PlacedTimelineBar } from "@/lib/timeline-layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented";
import { TaskCheckbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ContourDrawing } from "@/components/contour/ContourDrawing";

const ROW_H = 40;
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

export function TimelineView() {
  const {
    data,
    visibleCalRange,
    listOf,
    setUI,
    createTask,
    updateTask,
    toggleTask,
  } = useAppStore();

  const [rangeStart, rangeEnd] = visibleCalRange;
  const totalDays = data.ui.tlSpan;
  const td = todayISO();

  const days = useMemo(() => {
    const startD = parseISO(rangeStart);
    return Array.from({ length: totalDays }, (_, i) => {
      const d = addDays(startD, i);
      const ds = iso(d);
      return {
        ds,
        d,
        dow: WEEK_CN[d.getDay()],
        num: d.getDate(),
        lunar: lunarShort(d),
        isToday: ds === td,
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
      };
    });
  }, [rangeStart, totalDays, td]);

  const todayColIdx = useMemo(
    () => days.findIndex((x) => x.isToday),
    [days]
  );

  // Build swimlanes based on tlScope: 'all' (by List) or specific listId (by Section)
  const scopedList = useMemo(() => {
    if (data.ui.tlScope === "all") return null;
    return data.lists.find((l) => l.id === data.ui.tlScope) ?? null;
  }, [data.ui.tlScope, data.lists]);

  const swimlanes = useMemo<SwimlaneDef[]>(() => {
    const baseTasks = data.tasks.filter((t) => {
      if (!t.date) return false;
      if (data.ui.tlOnlyMulti && !isMultiDay(t)) return false;
      return true;
    });

    if (!scopedList) {
      // Global scope: 1 swimlane per list (+ inbox if it has dated tasks)
      const listLanes: SwimlaneDef[] = data.lists.map((l) => ({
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

    // Single-list scope: 1 swimlane per section (+ 未分组 if needed)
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
  }, [data.tasks, data.lists, data.ui.tlOnlyMulti, scopedList]);

  const packedLanes = useMemo(
    () =>
      swimlanes.map((lane) => ({
        lane,
        packed: packTimelineLane(lane.tasks, rangeStart, rangeEnd),
      })),
    [swimlanes, rangeStart, rangeEnd]
  );

  // Active pointer interaction states
  const [barDrag, setBarDrag] = useState<BarInteraction | null>(null);
  const barDragRef = useRef<BarInteraction | null>(null);
  barDragRef.current = barDrag;

  const [createDrag, setCreateDrag] = useState<CreateDragState | null>(null);
  const createDragRef = useRef<CreateDragState | null>(null);
  createDragRef.current = createDrag;

  // Sidebar HTML5 drop hover preview
  const [sidebarDrop, setSidebarDrop] = useState<{ laneId: string; col: number } | null>(null);

  const laneById = useCallbackRef(
    (id: string) => swimlanes.find((l) => l.id === id) ?? null
  );

  // Global pointer listeners for bar move / resize / empty-track drag-create
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const bd = barDragRef.current;
      if (bd) {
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
        const col = clamp(
          Math.floor((e.clientX - cd.trackLeft) / cd.colW),
          0,
          totalDays - 1
        );
        const moved = cd.moved || col !== cd.anchorCol;
        setCreateDrag({ ...cd, curCol: col, moved });
      }
    };

    const finishDrag = (commit: boolean) => {
      document.documentElement.classList.remove("is-dragging", "is-resizing-x");
      const bd = barDragRef.current;
      if (bd) {
        setBarDrag(null);
        if (!bd.moved) {
          // Plain click selects task in Detail Panel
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
          const laneChanged = bd.targetLaneId !== bd.originLaneId && Boolean(nextLane);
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
          updateTask(t.id, patch, `「${t.title}」移至 ${rangeLabel}${laneNote}`, true);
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
            `「${t.title}」时长改为 ${nextSpan} 天`,
            true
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
            `「${t.title}」改为 ${mdLabel(clampedStart)} 起 · 共 ${nextSpan} 天`,
            true
          );
        }
        return;
      }

      const cd = createDragRef.current;
      if (cd) {
        setCreateDrag(null);
        if (!commit || !cd.moved) return;
        const lane = laneById(cd.laneId);
        if (!lane) return;
        const c0 = Math.min(cd.anchorCol, cd.curCol);
        const c1 = Math.max(cd.anchorCol, cd.curCol);
        const startDate = days[c0]?.ds;
        const endDate = days[c1]?.ds;
        if (!startDate || !endDate) return;
        const created = createTask({
          title: "",
          list: lane.listId,
          section: lane.section,
          date: startDate,
          endDate: endDate > startDate ? endDate : null,
        });
        setUI({ sel: created.id });
      }
    };

    const onPointerUp = () => finishDrag(true);
    const onPointerCancel = () => finishDrag(false);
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
  }, [totalDays, days, scopedList, listOf, laneById, setUI, updateTask, createTask]);

  const startBarPointerDown = (
    e: React.PointerEvent,
    mode: "move" | "resize-start" | "resize-end",
    task: Task,
    laneId: string
  ) => {
    if (e.button !== 0) return;
    if (
      mode === "move" &&
      (e.target as HTMLElement).closest('button[role="checkbox"], [data-tl-resize]')
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const track = (e.currentTarget as HTMLElement).closest<HTMLElement>("[data-tl-track]");
    const colW = track ? track.getBoundingClientRect().width / totalDays : 112;
    document.documentElement.classList.add(
      mode === "move" ? "is-dragging" : "is-resizing-x"
    );
    setBarDrag({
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
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("[data-tl-bar]")) return;
    const track = e.currentTarget as HTMLElement;
    const rect = track.getBoundingClientRect();
    const colW = rect.width / totalDays;
    const col = clamp(Math.floor((e.clientX - rect.left) / colW), 0, totalDays - 1);
    setCreateDrag({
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
    const created = createTask({
      title: "",
      list: lane.listId,
      section: lane.section,
      date: ds,
      endDate: addDaysISO(ds, 1), // Default 2-day multi-day task on Timeline double-click
    });
    setUI({ sel: created.id });
  };

  const handleTrackDragOver = (e: React.DragEvent, laneId: string) => {
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const col = clamp(
      Math.floor((e.clientX - rect.left) / (rect.width / totalDays)),
      0,
      totalDays - 1
    );
    setSidebarDrop({ laneId, col });
  };

  const handleTrackDrop = (e: React.DragEvent, lane: SwimlaneDef) => {
    e.preventDefault();
    const dropInfo = sidebarDrop;
    setSidebarDrop(null);
    const taskId = e.dataTransfer.getData("text/task-id");
    if (!taskId) return;
    const col = dropInfo?.laneId === lane.id ? dropInfo.col : 0;
    const targetDate = days[col]?.ds;
    if (!targetDate) return;

    const existing = data.tasks.find((t) => t.id === taskId);
    const existingSpan = existing && existing.date ? spanDays(existing) : 1;
    const nextEnd = existingSpan > 1 ? addDaysISO(targetDate, existingSpan - 1) : null;

    const patch: Partial<Task> = {
      date: targetDate,
      endDate: nextEnd,
    };
    if (!scopedList) {
      patch.list = lane.listId;
      patch.section = listOf(lane.listId).sections[0] ?? null;
    } else {
      patch.list = scopedList.id;
      patch.section = lane.section;
    }

    updateTask(
      taskId,
      patch,
      `已排入「${lane.title}」· ${mdLabel(targetDate)}`,
      true
    );
  };

  // Compute live preview bounds for a bar currently being dragged/resized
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

  // Column min width adapts to 7-day vs 14-day view
  const minTrackWidth = totalDays === 7 ? 720 : 1280;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 px-4 sm:px-6 pb-4">
      {/* Timeline Sub-Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        {/* Scope Switcher: All Lists vs Single List Sections */}
        <Select
          value={data.ui.tlScope}
          onValueChange={(val) => setUI({ tlScope: val })}
        >
          <SelectTrigger aria-label="泳道维度" className="min-w-[186px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部清单（按清单分泳道）</SelectItem>
            <SelectSeparator />
            {data.lists.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.emoji} {l.name}（按分组分泳道）
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Window Span Toggle */}
        <SegmentedControl<"7" | "14">
          ariaLabel="时间线跨度"
          size="sm"
          value={String(data.ui.tlSpan) as "7" | "14"}
          onChange={(v) => setUI({ tlSpan: Number(v) as 7 | 14 })}
          options={[
            { value: "7", label: "7 天" },
            { value: "14", label: "14 天" },
          ]}
        />

        {/* Multi-day Only Filter Chip (6px Icemint Contour chip) */}
        <button
          type="button"
          aria-pressed={data.ui.tlOnlyMulti}
          onClick={() => setUI({ tlOnlyMulti: !data.ui.tlOnlyMulti })}
          className={cn(
            "inline-flex items-center gap-1.5 h-8 rounded-[6px] px-3 text-[12.5px] transition-shadow cursor-pointer",
            data.ui.tlOnlyMulti
              ? "bg-[var(--pastel-mint)] text-foreground font-semibold shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
              : "bg-card text-muted-foreground font-medium shadow-[var(--shadow-card)] hover:text-foreground"
          )}
        >
          <Filter className="h-3.5 w-3.5" />
          <span>仅看跨日</span>
        </button>

        {scopedList && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setUI({ module: "tasks", view: `list:${scopedList.id}` })
            }
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>打开「{scopedList.name}」清单</span>
          </Button>
        )}

        <span className="ml-auto hidden xl:inline text-[12px] text-muted-foreground">
          拖横条平移或跨泳道 · 拖左右边缘改天数 · 空白处拖拽划出跨日任务
        </span>
      </div>

      {/* Main Swimlane Board Card */}
      <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div
          role="region"
          aria-label="跨日任务时间线泳道"
          tabIndex={0}
          className="flex-1 min-h-0 overflow-auto focus:outline-none"
        >
          <div style={{ minWidth: `${minTrackWidth + 184}px` }}>
            {/* Sticky Date Header Row */}
            <div className="sticky top-0 z-20 flex border-b border-border bg-card">
              <div className="sticky left-0 z-30 w-[124px] sm:w-[184px] shrink-0 flex items-center justify-between px-3 sm:px-3.5 py-2.5 bg-card border-r border-border text-[12px] font-semibold text-muted-foreground">
                <span className="whitespace-nowrap">
                  {scopedList ? `${scopedList.emoji} 分组泳道` : "清单泳道"}
                </span>
                <span className="tabular-nums font-normal whitespace-nowrap">
                  {totalVisibleTasks}
                </span>
              </div>
              <div
                className="flex-1 grid"
                style={{ gridTemplateColumns: `repeat(${totalDays}, minmax(0, 1fr))` }}
              >
                {days.map((day) => (
                  <div
                    key={day.ds}
                    className={cn(
                      "flex flex-col items-center justify-center py-2 px-1 border-r border-border/60 last:border-r-0",
                      day.isWeekend && !day.isToday && "bg-background/55",
                      day.isToday && "bg-[var(--pastel-mint)]/55"
                    )}
                  >
                    <span
                      className={cn(
                        "text-[11.5px] leading-tight",
                        day.isToday
                          ? "font-semibold text-primary"
                          : "text-muted-foreground"
                      )}
                    >
                      {day.dow}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 inline-flex items-center justify-center h-6 min-w-[26px] px-1.5 rounded-[5px] text-[13.5px] tabular-nums",
                        day.isToday
                          ? "bg-primary text-primary-foreground font-bold"
                          : "font-semibold text-foreground"
                      )}
                    >
                      {day.num}
                    </span>
                    {totalDays === 7 && day.lunar && (
                      <span className="text-[10.5px] text-[var(--ic-tertiary)] mt-0.5">
                        {day.lunar}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Swimlanes */}
            <div className="divide-y divide-border">
              {packedLanes.map(({ lane, packed }) => {
                const collapseKey = `tl:${lane.id}`;
                const collapsed = Boolean(data.ui.collapsed[collapseKey]);
                const laneHeight = collapsed
                  ? 44
                  : Math.max(60, packed.rowCount * ROW_H + LANE_PAD_Y * 2);
                const isTargetDrop =
                  (barDrag?.moved &&
                    barDrag.mode === "move" &&
                    barDrag.targetLaneId === lane.id &&
                    barDrag.originLaneId !== lane.id) ||
                  sidebarDrop?.laneId === lane.id;

                return (
                  <div
                    key={lane.id}
                    data-tl-lane={lane.id}
                    className={cn(
                      "flex transition-colors",
                      isTargetDrop && "bg-[var(--pastel-mint)]/25"
                    )}
                    style={{ minHeight: `${laneHeight}px` }}
                  >
                    {/* Sticky Left Swimlane Label */}
                    <div className="sticky left-0 z-10 w-[124px] sm:w-[184px] shrink-0 flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 bg-card border-r border-border group/lane">
                      <button
                        type="button"
                        aria-expanded={!collapsed}
                        onClick={() =>
                          setUI((prev) => ({
                            collapsed: {
                              ...prev.collapsed,
                              [collapseKey]: !collapsed,
                            },
                          }))
                        }
                        className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer group"
                      >
                        <span
                          className={cn(
                            "grid place-items-center h-6 w-6 sm:h-7 sm:w-7 rounded-[5px] border-[1.2px] border-[var(--ic-ink)] text-[13px] sm:text-[14px] shrink-0",
                            `pastel-${lane.pastel}`
                          )}
                        >
                          {lane.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] sm:text-[13.5px] font-semibold text-foreground leading-tight">
                            {lane.title}
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                            {packed.bars.length} 项
                          </div>
                        </div>
                        <ChevronDown
                          className={cn(
                            "hidden sm:block h-3.5 w-3.5 text-muted-foreground transition-transform shrink-0 opacity-60 group-hover:opacity-100",
                            collapsed && "-rotate-90"
                          )}
                        />
                      </button>

                      {/* Quick Add into this Lane */}
                      <button
                        type="button"
                        aria-label={`在「${lane.title}」新建跨日任务`}
                        title={`在「${lane.title}」新建跨日任务`}
                        onClick={() => {
                          const start = days[todayColIdx >= 0 ? todayColIdx : 0].ds;
                          const created = createTask({
                            title: "",
                            list: lane.listId,
                            section: lane.section,
                            date: start,
                            endDate: addDaysISO(start, 1),
                          });
                          setUI({ sel: created.id });
                        }}
                        className="hidden sm:grid h-6 w-6 place-items-center rounded-[5px] text-muted-foreground hover:bg-[var(--ic-hover)] hover:text-foreground cursor-pointer shrink-0 opacity-60 group-hover/lane:opacity-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Right Track Grid */}
                    <div
                      data-tl-track
                      onPointerDown={(e) =>
                        !collapsed && startEmptyTrackPointerDown(e, lane.id)
                      }
                      onDoubleClick={(e) =>
                        !collapsed && handleEmptyDoubleClick(e, lane)
                      }
                      onDragOver={(e) => handleTrackDragOver(e, lane.id)}
                      onDragLeave={() =>
                        setSidebarDrop((prev) =>
                          prev?.laneId === lane.id ? null : prev
                        )
                      }
                      onDrop={(e) => handleTrackDrop(e, lane)}
                      className="relative flex-1 select-none cursor-crosshair"
                      style={{ height: `${laneHeight}px` }}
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

                      {/* Vertical Today Indicator Line (Teal #2BB7BA per DESIGN.md) */}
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
                                (Math.min(createDrag.anchorCol, createDrag.curCol) /
                                  totalDays) *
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

                      {/* Sidebar Drag Drop Cell Preview */}
                      {sidebarDrop && sidebarDrop.laneId === lane.id && (
                        <div
                          className="absolute z-10 top-2 bottom-2 rounded-[6px] border-[1.5px] border-dashed border-primary bg-primary/12 pointer-events-none"
                          style={{
                            left: `calc(${(sidebarDrop.col / totalDays) * 100}% + 4px)`,
                            width: `calc(${(1 / totalDays) * 100}% - 8px)`,
                          }}
                        />
                      )}

                      {/* Collapsed Summary Pill */}
                      {collapsed ? (
                        <div className="relative z-[6] flex items-center h-full px-3 text-[12px] text-muted-foreground">
                          {packed.bars.length > 0
                            ? `已折叠 ${packed.bars.length} 个排期任务`
                            : "当前时间窗无任务"}
                        </div>
                      ) : (
                        packed.bars.map((bar) => {
                          const t = bar.task;
                          const selected = data.ui.sel === t.id;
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
                              tabIndex={0}
                              aria-current={selected ? "true" : undefined}
                              aria-label={`${t.title}，${mdLabel(t.date!)}${
                                bounds.liveSpan > 1
                                  ? ` 起共 ${bounds.liveSpan} 天`
                                  : ""
                              }`}
                              onPointerDown={(e) =>
                                startBarPointerDown(e, "move", t, lane.id)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setUI({ sel: t.id });
                                }
                              }}
                              className={cn(
                                "group absolute z-[6] flex items-center gap-1.5 h-[34px] border text-foreground transition-shadow cursor-grab active:cursor-grabbing",
                                bounds.colSpan === 1 ? "px-1.5 pr-2.5" : "px-2.5",
                                `pastel-${lane.pastel}`,
                                bar.clippedLeft ? "rounded-l-[2px]" : "rounded-l-[6px]",
                                bar.clippedRight ? "rounded-r-[2px]" : "rounded-r-[6px]",
                                selected &&
                                  "border-[var(--ic-ink)] border-[1.5px] shadow-[var(--shadow-card)] z-[8]",
                                bounds.isDragging &&
                                  "border-[var(--ic-ink)] border-[1.5px] shadow-[var(--shadow-float)] z-[12]",
                                hiddenInOrigin && "opacity-35",
                                t.done && "opacity-55"
                              )}
                              style={{
                                top: `${LANE_PAD_Y + bar.row * ROW_H + 3}px`,
                                left: `calc(${(bounds.startCol / totalDays) * 100}% + 4px)`,
                                width: `calc(${(bounds.colSpan / totalDays) * 100}% - 8px)`,
                              }}
                            >
                              {/* Left Resize Handle */}
                              {!bar.clippedLeft && (
                                <span
                                  data-tl-resize="start"
                                  title="拖动调整开始日期"
                                  onPointerDown={(e) =>
                                    startBarPointerDown(e, "resize-start", t, lane.id)
                                  }
                                  className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center"
                                />
                              )}

                              <TaskCheckbox
                                size="sm"
                                checked={t.done}
                                priority={t.pri}
                                aria-label={`完成：${t.title}`}
                                onCheckedChange={() => toggleTask(t.id)}
                                className="h-4 w-4 shrink-0"
                              />

                              <span
                                className={cn(
                                  "min-w-0 flex-1 truncate text-[12.5px] leading-none",
                                  selected ? "font-semibold" : "font-medium",
                                  t.done && "line-through text-muted-foreground"
                                )}
                              >
                                {bar.clippedLeft ? "← " : ""}
                                {t.title || "未命名任务"}
                                {bar.clippedRight ? " →" : ""}
                              </span>

                              {bounds.liveSpan >= 2 && bounds.colSpan >= 2 && (
                                <span className="shrink-0 rounded-[4px] bg-card/85 px-1.5 py-0.5 text-[10.5px] font-semibold text-foreground tabular-nums">
                                  {bounds.liveSpan}天
                                </span>
                              )}

                              {/* Right Resize Handle (matches reference screenshot's subtle pill grip) */}
                              {!bar.clippedRight && (
                                <span
                                  data-tl-resize="end"
                                  title="拖动调整结束日期"
                                  onPointerDown={(e) =>
                                    startBarPointerDown(e, "resize-end", t, lane.id)
                                  }
                                  className="absolute right-0 top-0 bottom-0 w-3 cursor-ew-resize flex items-center justify-end pr-1"
                                >
                                  <span className="h-3.5 w-[3px] rounded-full bg-[var(--ic-ink)]/35 group-hover:bg-[var(--ic-ink)]/75 transition-colors" />
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {totalVisibleTasks === 0 && (
              <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                <ContourDrawing variant="timeline" className="h-[104px] w-[156px] mb-2" />
                <p className="text-[14px] font-medium text-foreground">
                  这段时间还没有符合条件的任务
                </p>
                <p className="mt-1 text-[12.5px] text-muted-foreground">
                  可以直接在上方任意泳道空白处左右拖拽划出跨日任务，或从左侧「待安排」拖入。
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return React.useCallback(((...args: never[]) => ref.current(...args)) as T, []);
}
