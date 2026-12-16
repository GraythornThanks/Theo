import React, { useEffect, useMemo, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { cn } from "@/lib/utils";
import { usePlannerStore } from "@/stores/plannerStore";
import {
  TaskDragHandleButton,
  useTaskDraggable,
  type PlannerDropTargetData,
} from "@/components/planner/PlannerDndContext";
import {
  PRI_LABELS,
  type PastelKey,
  type Task,
  type TaskList,
} from "@/types/domain";
import {
  addDays,
  effectiveEndDate,
  iso,
  todayISO,
  whenLabel,
} from "@/lib/dates";
import { ScreenTitle } from "@/components/ui/screen-title";
import { SegmentedControl } from "@/components/ui/segmented";
import { TaskCheckbox } from "@/components/ui/checkbox";

interface QuadDef {
  pri: 3 | 2 | 1 | 0;
  numeral: string;
  name: string;
  hint: string;
  pastel: PastelKey;
}

const QUADS: QuadDef[] = [
  { pri: 3, numeral: "Ⅰ", name: "重要且紧急", hint: "马上做", pastel: "blush" },
  { pri: 2, numeral: "Ⅱ", name: "重要不紧急", hint: "排进日程，别拖成Ⅰ", pastel: "cream" },
  { pri: 1, numeral: "Ⅲ", name: "紧急不重要", hint: "尽快打发，能简化就简化", pastel: "ice" },
  { pri: 0, numeral: "Ⅳ", name: "不紧急不重要", hint: "有空再说", pastel: "mint" },
];

function DraggableMatrixRow({
  task,
  list,
  when,
  selected,
  onToggle,
  onSelect,
}: {
  task: Task;
  list: TaskList;
  when: { text: string; late: boolean };
  selected: boolean;
  onToggle: () => void;
  onSelect: () => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useTaskDraggable(
    `matrix-task:${task.id}`,
    task.id
  );

  return (
    <li
      ref={setNodeRef}
      className={cn(
        "group flex items-center gap-2 px-1.5 py-2 rounded-[6px] hover:bg-[var(--ic-hover)] transition-all",
        selected && "ic-selected",
        isDragging && "opacity-40"
      )}
    >
      <TaskDragHandleButton
        title={task.title}
        attributes={attributes}
        listeners={listeners}
        className="opacity-55 group-hover:opacity-100 focus-visible:opacity-100"
      />
      <TaskCheckbox
        size="sm"
        checked={task.done}
        priority={task.pri}
        onCheckedChange={onToggle}
      />
      <button
        type="button"
        onClick={onSelect}
        className="min-w-0 flex-1 text-left cursor-pointer"
      >
        <div className="truncate text-[14px] font-medium text-foreground">
          {task.title || "未命名任务"}
        </div>
        <div className="text-[11.5px] text-muted-foreground truncate">
          {list.emoji} {list.name}
        </div>
      </button>
      {when.text && (
        <span
          className={cn(
            "shrink-0 text-[12px] tabular-nums",
            when.late ? "text-destructive font-medium" : "text-muted-foreground"
          )}
        >
          {when.text}
        </span>
      )}
    </li>
  );
}

function DroppableQuadrant({
  quad,
  tasks,
  td,
  selectedId,
  listOf,
  draft,
  onDraftChange,
  onDraftSubmit,
  onToggle,
  onSelect,
}: {
  quad: QuadDef;
  tasks: Task[];
  td: string;
  selectedId: string | null;
  listOf: (id: string) => TaskList;
  draft: string;
  onDraftChange: (v: string) => void;
  onDraftSubmit: () => void;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const dropData: PlannerDropTargetData = {
    kind: "matrix-pri",
    pri: quad.pri,
  };
  const { setNodeRef, isOver } = useDroppable({
    id: `matrix-quad:${quad.pri}`,
    data: dropData,
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={quad.name}
      className={cn(
        "flex flex-col min-h-[220px] md:min-h-0 rounded-[8px] bg-card shadow-[var(--shadow-card)] overflow-hidden transition-shadow",
        isOver && "ic-selected"
      )}
    >
      {/* Pastel Quadrant Band Header */}
      <header
        className={cn(
          "flex items-center gap-2.5 px-4 py-3 shrink-0",
          `pastel-${quad.pastel}`
        )}
      >
        <span className="grid place-items-center h-6 w-6 rounded-[5px] bg-card border-[1.2px] border-[var(--ic-ink)] text-[12px] font-bold text-foreground">
          {quad.numeral}
        </span>
        <h2 className="text-[14.5px] font-semibold text-foreground">
          {quad.name}
        </h2>
        <span className="text-[12.5px] text-muted-foreground tabular-nums">
          {tasks.length}
        </span>
        <span className="ml-auto text-[12px] text-muted-foreground hidden sm:inline">
          {quad.hint}
        </span>
      </header>

      {/* Task Rows */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2">
        {tasks.length === 0 ? (
          <p className="px-2 py-4 text-[13px] text-muted-foreground">
            把任务拖到这里，优先级会改成「{PRI_LABELS[quad.pri]}」。
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {tasks.map((t) => (
              <DraggableMatrixRow
                key={t.id}
                task={t}
                list={listOf(t.list)}
                when={whenLabel(t, td)}
                selected={selectedId === t.id}
                onToggle={() => onToggle(t.id)}
                onSelect={() => onSelect(t.id)}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Inline Quick Add */}
      <div className="px-3 py-2 border-t border-border shrink-0">
        <input
          id={quad.pri === 3 ? "q-add-3" : undefined}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              onDraftSubmit();
            }
          }}
          placeholder={`+ 添加到「${quad.name}」`}
          aria-label={`添加到${quad.name}`}
          className="w-full h-8 rounded-[6px] bg-transparent px-2 text-[13px] text-foreground placeholder:text-[var(--ic-tertiary)] focus:bg-background focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
        />
      </div>
    </section>
  );
}

export function MatrixPage() {
  const tasks = usePlannerStore((s) => s.tasks);
  const ui = usePlannerStore((s) => s.ui);
  const listOf = usePlannerStore((s) => s.listOf);
  const setUI = usePlannerStore((s) => s.setUI);
  const toggleTask = usePlannerStore((s) => s.toggleTask);
  const addTaskFromQuick = usePlannerStore((s) => s.addTaskFromQuick);

  const [drafts, setDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = "四象限矩阵 | Theo";
    }
  }, []);

  const td = todayISO();
  const wkEnd = iso(addDays(new Date(), 7));

  const openTasks = useMemo(() => {
    const all = ui.quadScope === "all";
    return tasks.filter((t) => {
      if (t.done) return false;
      if (all) return true;
      const end = effectiveEndDate(t);
      return Boolean(t.date && end && t.date <= wkEnd);
    });
  }, [tasks, ui.quadScope, wkEnd]);

  const sortByDate = (arr: Task[]) =>
    [...arr].sort(
      (a, b) =>
        (a.date || "9999").localeCompare(b.date || "9999") ||
        (a.time || "99").localeCompare(b.time || "99")
    );

  return (
    <div className="h-full flex flex-col overflow-y-auto md:overflow-hidden safe-scroll-pad px-4 sm:px-7 py-5 sm:py-6 pb-24 md:pb-6">
      <header className="flex flex-wrap items-center justify-between gap-3 mb-5 shrink-0">
        <ScreenTitle bold="四象限" light="矩阵" />
        <SegmentedControl<"all" | "week">
          ariaLabel="四象限范围"
          size="sm"
          value={ui.quadScope}
          onChange={(val) => setUI({ quadScope: val })}
          options={[
            { value: "all", label: "全部未完成" },
            { value: "week", label: "7 天内到期" },
          ]}
        />
      </header>

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 md:grid-rows-2 gap-4">
        {QUADS.map((q) => (
          <DroppableQuadrant
            key={q.pri}
            quad={q}
            tasks={sortByDate(openTasks.filter((t) => t.pri === q.pri))}
            td={td}
            selectedId={ui.sel}
            listOf={listOf}
            draft={drafts[q.pri] || ""}
            onDraftChange={(val) =>
              setDrafts((prev) => ({ ...prev, [q.pri]: val }))
            }
            onDraftSubmit={() => {
              const raw = (drafts[q.pri] || "").trim();
              if (!raw) return;
              addTaskFromQuick(raw, { pri: q.pri });
              setDrafts((prev) => ({ ...prev, [q.pri]: "" }));
            }}
            onToggle={(id) => toggleTask(id)}
            onSelect={(id) => setUI({ sel: id })}
          />
        ))}
      </div>
    </div>
  );
}
