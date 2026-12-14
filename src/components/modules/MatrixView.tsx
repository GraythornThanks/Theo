import React, { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import { PRI_LABELS, type PastelKey, type Task } from "@/types/domain";
import { addDays, effectiveEndDate, iso, todayISO, whenLabel } from "@/lib/dates";
import { ScreenTitle } from "@/components/ui/screen-title";
import { SegmentedControl } from "@/components/ui/segmented";
import { TaskCheckbox } from "@/components/ui/checkbox";

const QUADS: Array<{
  pri: 3 | 2 | 1 | 0;
  numeral: string;
  name: string;
  hint: string;
  pastel: PastelKey;
}> = [
  { pri: 3, numeral: "Ⅰ", name: "重要且紧急", hint: "马上做", pastel: "blush" },
  { pri: 2, numeral: "Ⅱ", name: "重要不紧急", hint: "排进日程，别拖成Ⅰ", pastel: "cream" },
  { pri: 1, numeral: "Ⅲ", name: "紧急不重要", hint: "尽快打发，能简化就简化", pastel: "ice" },
  { pri: 0, numeral: "Ⅳ", name: "不紧急不重要", hint: "有空再说", pastel: "mint" },
];

export function MatrixView() {
  const { data, listOf, setUI, toggleTask, updateTask, addTaskFromQuick } = useAppStore();
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [dragOverPri, setDragOverPri] = useState<number | null>(null);

  const td = todayISO();
  const wkEnd = iso(addDays(new Date(), 7));

  const openTasks = useMemo(() => {
    const all = data.ui.quadScope === "all";
    return data.tasks.filter((t) => {
      if (t.done) return false;
      if (all) return true;
      const end = effectiveEndDate(t);
      return Boolean(t.date && end && t.date <= wkEnd);
    });
  }, [data.tasks, data.ui.quadScope, wkEnd]);

  const sortByDate = (arr: Task[]) =>
    [...arr].sort(
      (a, b) =>
        (a.date || "9999").localeCompare(b.date || "9999") ||
        (a.time || "99").localeCompare(b.time || "99")
    );

  return (
    <div className="h-full flex flex-col overflow-y-auto md:overflow-hidden px-4 sm:px-7 py-5 sm:py-6 pb-24 md:pb-6">
      <header className="flex flex-wrap items-center justify-between gap-3 mb-5 shrink-0">
        <ScreenTitle bold="四象限" light="矩阵" />
        <SegmentedControl<"all" | "week">
          ariaLabel="四象限范围"
          size="sm"
          value={data.ui.quadScope}
          onChange={(val) => setUI({ quadScope: val })}
          options={[
            { value: "all", label: "全部未完成" },
            { value: "week", label: "7 天内到期" },
          ]}
        />
      </header>

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 md:grid-rows-2 gap-4">
        {QUADS.map((q) => {
          const ts = sortByDate(openTasks.filter((t) => t.pri === q.pri));
          return (
            <section
              key={q.pri}
              aria-label={q.name}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverPri(q.pri);
              }}
              onDragLeave={() => setDragOverPri(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverPri(null);
                const taskId = e.dataTransfer.getData("text/task-id");
                if (!taskId) return;
                updateTask(taskId, { pri: q.pri }, `改为${PRI_LABELS[q.pri]}`, true);
              }}
              className={cn(
                "flex flex-col min-h-[220px] md:min-h-0 rounded-[8px] bg-card shadow-[var(--shadow-card)] overflow-hidden transition-shadow",
                dragOverPri === q.pri && "ic-selected"
              )}
            >
              {/* Pastel Quadrant Band Header */}
              <header
                className={cn(
                  "flex items-center gap-2.5 px-4 py-3 shrink-0",
                  `pastel-${q.pastel}`
                )}
              >
                <span className="grid place-items-center h-6 w-6 rounded-[5px] bg-card border-[1.2px] border-[var(--ic-ink)] text-[12px] font-bold text-foreground">
                  {q.numeral}
                </span>
                <h2 className="text-[14.5px] font-semibold text-foreground">{q.name}</h2>
                <span className="text-[12.5px] text-muted-foreground tabular-nums">
                  {ts.length}
                </span>
                <span className="ml-auto text-[12px] text-muted-foreground hidden sm:inline">
                  {q.hint}
                </span>
              </header>

              {/* Task Rows */}
              <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2">
                {ts.length === 0 ? (
                  <p className="px-2 py-4 text-[13px] text-muted-foreground">
                    把任务拖到这里，优先级会改成「{PRI_LABELS[q.pri]}」。
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {ts.map((t) => {
                      const l = listOf(t.list);
                      const w = whenLabel(t, td);
                      const selected = data.ui.sel === t.id;
                      return (
                        <li
                          key={t.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/task-id", t.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          className={cn(
                            "flex items-center gap-2.5 px-2 py-2 rounded-[6px] cursor-grab active:cursor-grabbing hover:bg-[var(--ic-hover)]",
                            selected && "ic-selected"
                          )}
                        >
                          <TaskCheckbox
                            size="sm"
                            checked={t.done}
                            priority={t.pri}
                            onCheckedChange={() => toggleTask(t.id)}
                          />
                          <button
                            type="button"
                            onClick={() => setUI({ sel: t.id })}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="truncate text-[14px] font-medium text-foreground">
                              {t.title}
                            </div>
                            <div className="text-[11.5px] text-muted-foreground truncate">
                              {l.emoji} {l.name}
                            </div>
                          </button>
                          {w.text && (
                            <span
                              className={cn(
                                "shrink-0 text-[12px] tabular-nums",
                                w.late ? "text-destructive font-medium" : "text-muted-foreground"
                              )}
                            >
                              {w.text}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Inline Quick Add */}
              <div className="px-3 py-2 border-t border-border shrink-0">
                <input
                  id={q.pri === 3 ? "q-add-3" : undefined}
                  value={drafts[q.pri] || ""}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [q.pri]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      const raw = (drafts[q.pri] || "").trim();
                      if (!raw) return;
                      addTaskFromQuick(raw, { pri: q.pri });
                      setDrafts((prev) => ({ ...prev, [q.pri]: "" }));
                    }
                  }}
                  placeholder={`+ 添加到「${q.name}」`}
                  aria-label={`添加到${q.name}`}
                  className="w-full h-8 rounded-[6px] bg-transparent px-2 text-[13px] text-foreground placeholder:text-[var(--ic-tertiary)] focus:bg-background focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
                />
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
