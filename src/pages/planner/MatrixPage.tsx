import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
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
import { parseQuick, todayISO, whenLabel } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { ScreenTitle } from "@/components/ui/screen-title";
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
  justAdded,
  onToggle,
  onSelect,
}: {
  task: Task;
  list: TaskList;
  when: { text: string; late: boolean };
  selected: boolean;
  justAdded: boolean;
  onToggle: () => void;
  onSelect: () => void;
}) {
  const { node, setNodeRef, attributes, listeners, isDragging } = useTaskDraggable(
    `matrix-task:${task.id}`,
    task.id
  );

  useLayoutEffect(() => {
    if (justAdded) node.current?.scrollIntoView({ block: "nearest" });
  }, [justAdded, node]);

  return (
    <li
      ref={setNodeRef}
      className={cn(
        "@container group flex items-center gap-2 px-1.5 py-2 rounded-[6px] hover:bg-[var(--ic-hover)] transition-colors pointer-coarse:gap-0 pointer-coarse:px-0 pointer-coarse:py-1",
        justAdded && "bg-primary/15",
        selected && "ic-selected",
        isDragging && "opacity-40"
      )}
    >
      <TaskDragHandleButton
        title={task.title}
        attributes={attributes}
        listeners={listeners}
        className="touch-target opacity-65 group-hover:opacity-100 focus-visible:opacity-100"
      />
      <TaskCheckbox
        className="touch-target"
        aria-label={`完成任务：${task.title || "未命名任务"}`}
        size="sm"
        checked={task.done}
        priority={task.pri}
        onCheckedChange={onToggle}
      />
      <button
        type="button"
        onClick={onSelect}
        className="touch-target flex min-w-0 flex-1 flex-wrap items-center gap-x-2 text-left cursor-pointer pointer-coarse:px-1 @sm:grid @sm:grid-cols-[minmax(0,1fr)_auto]"
      >
        <span className="w-full line-clamp-2 text-[14px] font-medium text-foreground break-all @sm:truncate @sm:block">
          {task.title || "未命名任务"}
        </span>
        <span className="max-w-full truncate text-[11.5px] text-muted-foreground @sm:col-start-1">
          {list.emoji} {list.name}
        </span>
        {when.text && (
          <span className={cn(
            "text-[12px] tabular-nums @sm:col-start-2 @sm:row-start-1 @sm:row-span-2",
            when.late ? "text-destructive font-medium" : "text-muted-foreground"
          )}>
            {when.text}
          </span>
        )}
      </button>
    </li>
  );
}

function DroppableQuadrant({
  quad,
  tasks,
  td,
  selectedId,
  addedId,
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
  addedId: string | null;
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
        tasks.length > 1 && "max-md:min-h-[252px]",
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
                justAdded={addedId === t.id}
                onToggle={() => onToggle(t.id)}
                onSelect={() => onSelect(t.id)}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Inline Quick Add */}
      <form
        className="flex items-center gap-2 px-3 py-2 border-t border-border shrink-0 pointer-coarse:p-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          onDraftSubmit();
        }}
      >
        <input
          id={quad.pri === 3 ? "q-add-3" : undefined}
          enterKeyHint="done"
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault();
          }}
          placeholder={`+ 添加到「${quad.name}」`}
          aria-label={`添加到${quad.name}`}
          className="touch-target flex-1 min-w-0 h-8 rounded-[6px] bg-transparent px-2 text-[13px] text-foreground placeholder:text-[var(--ic-tertiary)] focus:bg-background focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
        />
        {draft.trim() && (
          <Button
            type="submit"
            size="sm"
            className="touch-target"
            aria-label={`确认添加到${quad.name}`}
            disabled={!parseQuick(draft).title}
          >
            添加
          </Button>
        )}
      </form>
    </section>
  );
}

export function MatrixPage() {
  const tasks = usePlannerStore((s) => s.tasks);
  const selectedId = usePlannerStore((s) => s.ui.sel);
  const listOf = usePlannerStore((s) => s.listOf);
  const setUI = usePlannerStore((s) => s.setUI);
  const toggleTask = usePlannerStore((s) => s.toggleTask);
  const addTaskFromQuick = usePlannerStore((s) => s.addTaskFromQuick);

  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [addedId, setAddedId] = useState<string | null>(null);

  useEffect(() => {
    if (!addedId) return;
    const timer = setTimeout(() => setAddedId(null), 1800);
    return () => clearTimeout(timer);
  }, [addedId]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = "四象限矩阵 | Theo";
    }
  }, []);

  const td = todayISO();
  const openTasks = useMemo(
    () => tasks.filter((task) => !task.done).sort(
      (a, b) =>
        (a.date || "9999").localeCompare(b.date || "9999") ||
        (a.time || "99").localeCompare(b.time || "99")
    ),
    [tasks]
  );

  return (
    <div className="h-full flex flex-col overflow-y-auto md:overflow-hidden safe-scroll-pad px-4 sm:px-7 py-5 sm:py-6 pb-24 md:pb-6">
      <header className="mb-5 shrink-0">
        <ScreenTitle bold="四象限" light="矩阵" />
      </header>

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 md:grid-rows-2 gap-4">
        {QUADS.map((q) => (
          <DroppableQuadrant
            key={q.pri}
            quad={q}
            tasks={openTasks.filter((t) => t.pri === q.pri)}
            td={td}
            selectedId={selectedId}
            addedId={addedId}
            listOf={listOf}
            draft={drafts[q.pri] || ""}
            onDraftChange={(val) =>
              setDrafts((prev) => ({ ...prev, [q.pri]: val }))
            }
            onDraftSubmit={() => {
              const raw = (drafts[q.pri] || "").trim();
              if (!raw) return;
              const added = addTaskFromQuick(raw, { pri: q.pri });
              if (!added) return;
              setAddedId(added.id);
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
