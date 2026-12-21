import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragCancelEvent,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  addDaysISO,
  dateText,
  dayWord,
  mdLabel,
  spanDays,
  todayISO,
} from "@/lib/dates";
import { PRI_LABELS, type Task } from "@/types/domain";
import { usePlannerStore } from "@/stores/plannerStore";

export interface DragPointerPos {
  clientX: number;
  clientY: number;
}

export type PlannerDropTargetData =
  | { kind: "task-group-date"; date: string }
  | { kind: "task-section"; listId: string; section: string | null }
  | { kind: "sidebar-today" }
  | { kind: "sidebar-list"; listId: string }
  | { kind: "matrix-pri"; pri: 0 | 1 | 2 | 3 }
  | { kind: "cal-month-day"; date: string }
  | { kind: "cal-allday"; date: string }
  | { kind: "cal-hourcol"; date: string; resolveTime: () => string }
  | {
      kind: "tl-lane";
      laneId: string;
      laneTitle: string;
      listId: string;
      section: string | null;
      scopedToList: boolean;
      resolveDate: () => string | null;
    };

interface PlannerDndContextValue {
  activeTaskId: string | null;
  dragPointer: DragPointerPos | null;
}

const PlannerDndContext = createContext<PlannerDndContextValue>({
  activeTaskId: null,
  dragPointer: null,
});

export function usePlannerDnd(): PlannerDndContextValue {
  return useContext(PlannerDndContext);
}

const plannerCollisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  if (pointerHits.length > 0) return pointerHits;
  return rectIntersection(args);
};

export function useTaskDraggable(dragId: string, taskId: string, disabled = false) {
  return useDraggable({
    id: dragId,
    disabled,
    data: { taskId },
  });
}

export function TaskDragHandleButton({
  title,
  attributes,
  listeners,
  className,
}: {
  title: string;
  attributes: ReturnType<typeof useDraggable>["attributes"];
  listeners: ReturnType<typeof useDraggable>["listeners"];
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={`拖动任务：${title || "未命名任务"}`}
      title="按住拖动"
      {...attributes}
      {...listeners}
      className={cn(
        "drag-handle grid place-items-center min-h-[28px] min-w-[24px] rounded-[5px] text-[var(--ic-tertiary)] hover:text-foreground hover:bg-[var(--ic-hover)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ic-ink)]",
        className
      )}
    >
      <GripVertical className="h-3.5 w-3.5" />
    </button>
  );
}

export function PlannerDndProvider({ children }: { children: React.ReactNode }) {
  const activeTaskId = usePlannerStore((s) => s.activeDragTaskId);
  const setActiveDragTaskId = usePlannerStore((s) => s.setActiveDragTaskId);
  const taskOf = usePlannerStore((s) => s.taskOf);
  const listOf = usePlannerStore((s) => s.listOf);
  const updateTask = usePlannerStore((s) => s.updateTask);
  const announce = usePlannerStore((s) => s.announce);

  const [dragPointer, setDragPointer] = useState<DragPointerPos | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor)
  );

  // Track live pointer coordinates during an active drag for hourly & timeline drop previews
  useEffect(() => {
    if (!activeTaskId) {
      setDragPointer(null);
      if (typeof document !== "undefined") {
        document.documentElement.classList.remove("is-dragging");
      }
      return;
    }
    if (typeof window === "undefined") return;
    const onPointerMove = (e: PointerEvent) => {
      setDragPointer({ clientX: e.clientX, clientY: e.clientY });
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, [activeTaskId]);

  useEffect(() => {
    return () => {
      if (typeof document !== "undefined") {
        document.documentElement.classList.remove("is-dragging");
      }
    };
  }, []);

  const handleDragStart = (event: DragStartEvent) => {
    const taskId = String(
      (event.active.data.current as { taskId?: string } | undefined)?.taskId || ""
    );
    if (!taskId) return;
    setActiveDragTaskId(taskId);
    if (typeof document !== "undefined") {
      document.documentElement.classList.add("is-dragging");
    }
    const activator = event.activatorEvent as PointerEvent | MouseEvent | undefined;
    if (activator && typeof activator.clientX === "number") {
      setDragPointer({ clientX: activator.clientX, clientY: activator.clientY });
    }
  };

  const handleDragCancel = (_event: DragCancelEvent) => {
    setActiveDragTaskId(null);
    setDragPointer(null);
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("is-dragging");
    }
    announce("已取消拖动");
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const taskId = String(
      (event.active.data.current as { taskId?: string } | undefined)?.taskId || ""
    );
    const overData = event.over?.data.current as PlannerDropTargetData | undefined;

    setActiveDragTaskId(null);
    setDragPointer(null);
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("is-dragging");
    }

    if (!taskId || !overData) return;
    const existing = taskOf(taskId);
    if (!existing || existing.anniversary) return;

    switch (overData.kind) {
      case "task-group-date": {
        if (existing.date === overData.date && !existing.endDate) return;
        updateTask(
          taskId,
          { date: overData.date, endDate: null },
          { toastMsg: `改到 ${dayWord(overData.date)}`, withUndo: true }
        );
        return;
      }
      case "task-section": {
        if (
          existing.list === overData.listId &&
          (existing.section ?? null) === (overData.section ?? null)
        ) {
          return;
        }
        updateTask(
          taskId,
          { list: overData.listId, section: overData.section ?? null },
          { toastMsg: `移到「${overData.section || "未分组"}」`, withUndo: true }
        );
        return;
      }
      case "sidebar-today": {
        const td = todayISO();
        if (existing.date === td && !existing.endDate) return;
        updateTask(
          taskId,
          { date: td, endDate: null },
          { toastMsg: "改到今天", withUndo: true }
        );
        return;
      }
      case "sidebar-list": {
        if (existing.list === overData.listId) return;
        const targetList = listOf(overData.listId);
        updateTask(
          taskId,
          { list: overData.listId, section: targetList.sections[0] ?? null },
          { toastMsg: `移到了「${targetList.name}」`, withUndo: true }
        );
        return;
      }
      case "matrix-pri": {
        if (existing.pri === overData.pri) return;
        updateTask(
          taskId,
          { pri: overData.pri },
          { toastMsg: `改为${PRI_LABELS[overData.pri]}`, withUndo: true }
        );
        return;
      }
      case "cal-month-day": {
        const span = existing.date ? spanDays(existing) : 1;
        const nextEnd = span > 1 ? addDaysISO(overData.date, span - 1) : null;
        if (existing.date === overData.date && existing.endDate === nextEnd) return;
        updateTask(
          taskId,
          { date: overData.date, endDate: nextEnd },
          {
            toastMsg: `改到 ${dateText(
              overData.date,
              nextEnd,
              existing.time ?? null,
              existing.dur ?? 60
            )}`,
            withUndo: true,
          }
        );
        return;
      }
      case "cal-allday": {
        if (existing.date === overData.date && !existing.time) return;
        updateTask(
          taskId,
          { date: overData.date, time: null },
          { toastMsg: `改到 ${dayWord(overData.date)}（全天）`, withUndo: true }
        );
        return;
      }
      case "cal-hourcol": {
        const time = overData.resolveTime();
        if (
          existing.date === overData.date &&
          !existing.endDate &&
          existing.time === time
        ) {
          return;
        }
        updateTask(
          taskId,
          { date: overData.date, endDate: null, time },
          { toastMsg: `安排在 ${dayWord(overData.date)} ${time}`, withUndo: true }
        );
        return;
      }
      case "tl-lane": {
        const targetDate = overData.resolveDate();
        if (!targetDate) return;
        const span = existing.date ? spanDays(existing) : 1;
        const nextEnd = span > 1 ? addDaysISO(targetDate, span - 1) : null;
        const patch: Partial<Task> = {
          date: targetDate,
          endDate: nextEnd,
        };
        if (!overData.scopedToList) {
          patch.list = overData.listId;
          patch.section = listOf(overData.listId).sections[0] ?? null;
        } else {
          patch.list = overData.listId;
          patch.section = overData.section;
        }
        updateTask(
          taskId,
          patch,
          {
            toastMsg: `已排入「${overData.laneTitle}」· ${mdLabel(targetDate)}`,
            withUndo: true,
          }
        );
        return;
      }
    }
  };

  const activeTask = activeTaskId ? taskOf(activeTaskId) : null;
  const activeList = activeTask ? listOf(activeTask.list) : null;

  const ctxValue = useMemo(
    () => ({ activeTaskId, dragPointer }),
    [activeTaskId, dragPointer]
  );

  return (
    <PlannerDndContext.Provider value={ctxValue}>
      <DndContext
        sensors={sensors}
        collisionDetection={plannerCollisionDetection}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        {children}
        <DragOverlay dropAnimation={null}>
          {activeTask && activeList ? (
            <div className="pointer-events-none flex items-center gap-2 rounded-[8px] bg-card px-3 py-2 border-[1.5px] border-[var(--ic-ink)] shadow-[var(--shadow-float)] max-w-[280px]">
              <span
                className={cn(
                  "grid place-items-center h-6 w-6 rounded-[5px] border border-[var(--ic-ink)] text-[12px] shrink-0",
                  `pastel-${activeList.pastel}`
                )}
              >
                {activeList.emoji}
              </span>
              <span className="truncate text-[13.5px] font-semibold text-foreground">
                {activeTask.title || "未命名任务"}
              </span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </PlannerDndContext.Provider>
  );
}
