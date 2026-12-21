import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flag,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { enablePlannerNotices } from "@/adapters/plannerNotices";
import { useNoticeStatus } from "@/components/planner/PlannerNotices";
import { SegmentedControl } from "@/components/ui/segmented";
import { computeAllTags, usePlannerStore } from "@/stores/plannerStore";
import {
  INBOX_LIST,
  PRI_LABELS,
  type Habit,
  type Task,
  type TaskKind,
} from "@/types/domain";
import {
  WEEK_MON_FIRST,
  ALL_DAY_NOTICE_TIME,
  addDays,
  addDaysISO,
  dateText,
  diffDays,
  durText,
  isLate,
  iso,
  mdLabel,
  noticeAt,
  pad,
  spanDays,
  suggestNoticeTime,
  taskDatePresets,
  todayISO,
  uid,
} from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { TaskCheckbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ContourDrawing } from "@/components/contour/ContourDrawing";

/* ================= Habit Stats Helpers ================= */

function isHabitDone(h: Habit, ds: string): boolean {
  return (h.log[ds] || 0) >= h.target;
}

function habitStreak(h: Habit): number {
  let d = new Date();
  if (!isHabitDone(h, iso(d))) d = addDays(d, -1);
  let n = 0;
  while (isHabitDone(h, iso(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

function habitTotal(h: Habit): number {
  return Object.keys(h.log).filter((k) => isHabitDone(h, k)).length;
}

function habitLongest(h: Habit): number {
  const keys = Object.keys(h.log)
    .filter((k) => isHabitDone(h, k))
    .sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of keys) {
    run = prev && diffDays(k, prev) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

/* ================= Task Detail ================= */

function TaskDetailContent({ task }: { task: Task }) {
  const lists = usePlannerStore((s) => s.lists);
  const tasks = usePlannerStore((s) => s.tasks);
  const listOf = usePlannerStore((s) => s.listOf);
  const setUI = usePlannerStore((s) => s.setUI);
  const updateTask = usePlannerStore((s) => s.updateTask);
  const toggleTask = usePlannerStore((s) => s.toggleTask);
  const setCarryoverIgnored = usePlannerStore((s) => s.setCarryoverIgnored);
  const deleteTask = usePlannerStore((s) => s.deleteTask);
  const isDraft = usePlannerStore((s) => s.taskDraft?.id === task.id);
  const duplicateTask = usePlannerStore((s) => s.duplicateTask);

  const allTags = useMemo(() => computeAllTags(tasks), [tasks]);

  const [newSub, setNewSub] = useState("");
  const [newTag, setNewTag] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const list = listOf(task.list);
  const itemsDone = task.items.filter((i) => i.done).length;
  const span = spanDays(task);
  const late = isLate(task);
  const isEvent = task.kind === "event";
  const upcoming = isEvent && task.date && noticeAt(task.date, task.time) > Date.now();
  const noticeStatus = useNoticeStatus();
  const changeKind = (kind: TaskKind) => {
    if ((task.kind ?? "todo") === kind) return;
    const date = task.date || todayISO();
    const time = task.time || (task.endDate || date < todayISO() ? null : suggestNoticeTime(date));
    updateTask(task.id, kind === "event" ? { kind, date, time } : { kind }, isDraft ? undefined : {
      withUndo: true, toastMsg: kind === "event" ? "已转为事件" : "已转为待办",
    });
    if (kind === "event" && noticeAt(date, time) > Date.now()) void enablePlannerNotices();
  };

  useEffect(() => {
    if (titleRef.current && !titleRef.current.value) {
      titleRef.current.focus();
    }
  }, []);

  const setQuickDate = (nextDate: string | null) => {
    if (!nextDate) {
      updateTask(task.id, { date: null, endDate: null, time: null });
      setDateOpen(false);
      return;
    }
    const nextEnd = span > 1 ? addDaysISO(nextDate, span - 1) : null;
    updateTask(task.id, { date: nextDate, endDate: nextEnd });
  };

  const setQuickSpan = (days: number) => {
    const start = task.date || todayISO();
    updateTask(task.id, {
      date: start,
      endDate: days > 1 ? addDaysISO(start, days - 1) : null,
      time: days > 1 ? null : task.time,
    });
  };

  const addSubtask = () => {
    const text = newSub.trim();
    if (!text) return;
    updateTask(task.id, {
      items: [...task.items, { id: uid(), text, done: false }],
    });
    setNewSub("");
  };

  const addTag = () => {
    const clean = newTag.trim().replace(/^[#＃]/, "");
    if (!clean) return;
    if (!task.tags.includes(clean)) {
      updateTask(task.id, { tags: [...task.tags, clean] });
    }
    setNewTag("");
  };

  return (
    <div className="flex h-full flex-col bg-card">
      {/* Top Action Bar */}
      <header className="flex items-center gap-1.5 min-h-[54px] px-4 border-b border-border shrink-0 pointer-coarse:gap-0 pointer-coarse:px-1">
        {isEvent ? (
          <span className="touch-target grid size-7 shrink-0 place-items-center rounded-[5px] bg-[var(--pastel-cream)]">
            <Bell aria-label="事件" className="size-4" />
          </span>
        ) : <TaskCheckbox
          className="touch-target"
          disabled={isDraft}
          checked={task.done}
          priority={task.pri}
          aria-label={task.done ? "标记为未完成" : "完成任务"}
          onCheckedChange={() => toggleTask(task.id)}
        />}
        <span className="mx-1.5 h-4 w-px bg-border pointer-coarse:mx-0" aria-hidden="true" />

        {/* Date & Multi-day Range Popover */}
        <Popover open={dateOpen} onOpenChange={setDateOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "touch-target inline-flex items-center gap-1.5 min-w-0 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer hover:bg-[var(--ic-hover)] pointer-coarse:px-1.5 pointer-coarse:gap-1",
                !task.date && "text-muted-foreground",
                task.date && !late && "text-foreground",
                late && "text-destructive bg-[var(--pastel-blush)]/70"
              )}
            >
              <Calendar className="h-4 w-4 text-primary shrink-0" strokeWidth={1.7} />
              <span className="tabular-nums text-left leading-snug">
                {task.date
                  ? dateText(task.date, task.endDate, task.time, task.dur)
                  : "设置日期 / 跨日"}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 space-y-3">
            {/* Quick Date Presets */}
            <div className="grid grid-cols-2 gap-1.5">
              {taskDatePresets().map(([label, date]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setQuickDate(date)}
                  className="h-8 rounded-[6px] bg-muted/60 px-2.5 text-left text-[13px] font-medium text-foreground hover:bg-[var(--ic-hover)] cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Multi-day Span Quick Chips */}
            <div className="space-y-1.5 pt-1 border-t border-border">
              <div className="text-[12px] font-medium text-muted-foreground">跨日天数</div>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 5, 7].map((d) => {
                  const active = Boolean(task.date) && span === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setQuickSpan(d)}
                      className={cn(
                        "h-7 rounded-[6px] px-2.5 text-[12.5px] cursor-pointer transition-shadow",
                        active
                          ? "bg-[var(--pastel-mint)] font-semibold text-foreground shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
                          : "bg-muted/60 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {d === 1 ? "单日" : `${d} 天`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Explicit Date / EndDate / Time / Duration */}
            <div className="space-y-2 pt-2 border-t border-border text-[12.5px]">
              <label className="grid grid-cols-[58px_1fr] items-center gap-2 text-muted-foreground">
                <span>开始日期</span>
                <input
                  type="date"
                  value={task.date || ""}
                  onChange={(e) => {
                    const val = e.target.value || null;
                    updateTask(task.id, {
                      date: val,
                      endDate:
                        val && task.endDate && task.endDate > val
                          ? task.endDate
                          : null,
                    });
                  }}
                  className="h-8 rounded-[6px] border border-border bg-background px-2 text-foreground tabular-nums"
                />
              </label>
              <label className="grid grid-cols-[58px_1fr] items-center gap-2 text-muted-foreground">
                <span>结束日期</span>
                <input
                  type="date"
                  min={task.date || undefined}
                  value={task.endDate || ""}
                  onChange={(e) => {
                    const val = e.target.value || null;
                    const start = task.date || val;
                    updateTask(task.id, {
                      date: start,
                      endDate: val && start && val > start ? val : null,
                      time: val && start && val > start ? null : task.time,
                    });
                  }}
                  className="h-8 rounded-[6px] border border-border bg-background px-2 text-foreground tabular-nums"
                />
              </label>
              {span === 1 && (
                <>
                  <label className="grid grid-cols-[58px_1fr] items-center gap-2 text-muted-foreground">
                    <span>{upcoming ? "提醒时间" : "开始时刻"}</span>
                    <input
                      type="time"
                      step={isEvent ? 60 : 900}
                      value={task.time || ""}
                      onChange={(e) => {
                        const val = e.target.value || null;
                        updateTask(task.id, {
                          date: task.date || (val ? todayISO() : null),
                          time: val,
                        });
                      }}
                      className="h-8 rounded-[6px] border border-border bg-background px-2 text-foreground tabular-nums"
                    />
                  </label>
                  <label className="grid grid-cols-[58px_1fr] items-center gap-2 text-muted-foreground">
                    <span>持续时长</span>
                    <select
                      value={task.dur || 60}
                      onChange={(e) =>
                        updateTask(task.id, { dur: Number(e.target.value) })
                      }
                      className="h-8 rounded-[6px] border border-border bg-background px-2 text-foreground"
                    >
                      {[15, 30, 45, 60, 90, 120, 180, 240].map((m) => (
                        <option key={m} value={m}>
                          {durText(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>

            {(task.date || task.time) && (
              <div className="flex flex-col gap-1 pt-2 border-t border-border">
                {task.time && (
                  <button
                    type="button"
                    onClick={() => updateTask(task.id, { time: null })}
                    className="flex items-center gap-2 h-8 px-2 rounded-[6px] text-[13px] text-muted-foreground hover:bg-[var(--ic-hover)] hover:text-foreground cursor-pointer"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    不设具体时间
                  </button>
                )}
                {task.date && !isEvent && (
                  <button
                    type="button"
                    onClick={() => setQuickDate(null)}
                    className="flex items-center gap-2 h-8 px-2 rounded-[6px] text-[13px] text-destructive hover:bg-[var(--pastel-blush)]/60 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    清除日期
                  </button>
                )}
              </div>
            )}
          </PopoverContent>
        </Popover>

        <div className="flex-1" />

        {/* Priority Menu */}
        {!isEvent && <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="touch-target"
              aria-label={`优先级：${PRI_LABELS[task.pri]}`}
              title={PRI_LABELS[task.pri]}
            >
              <Flag
                className="h-4 w-4"
                style={{ color: `var(--pri-${task.pri})` }}
                strokeWidth={1.8}
              />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {([3, 2, 1, 0] as const).map((p) => (
              <DropdownMenuItem
                key={p}
                onSelect={() => updateTask(task.id, { pri: p })}
                className={cn(task.pri === p && "font-semibold")}
              >
                <Flag className="h-4 w-4" style={{ color: `var(--pri-${p})` }} />
                <span>{PRI_LABELS[p]}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>}

        {/* More Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="touch-target" aria-label="更多操作">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={isDraft} onSelect={() => duplicateTask(task.id)}>
              <Copy className="h-4 w-4" />
              复制一份
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => deleteTask(task.id)}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
              {isEvent ? "删除事件" : "删除任务"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="ghost"
          size="icon-sm"
          className="touch-target"
          aria-label="关闭详情"
          title="关闭（Esc）"
          onClick={() => setUI({ sel: null })}
        >
          <X className="h-4 w-4" />
        </Button>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {!task.done && (
          <div className="space-y-2">
            <SegmentedControl<TaskKind>
              ariaLabel="事项类型" className="grid grid-cols-2" size="sm"
              value={isEvent ? "event" : "todo"} onChange={changeKind}
              options={[
                { value: "todo", label: "待办" },
                { value: "event", label: "事件", icon: <Bell className="size-3.5" /> },
              ]}
            />
            {late && task.carryoverIgnored && (
              <div className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
                已忽略顺延
                <Button type="button" variant="outline" size="sm" className="touch-target"
                  onClick={() => setCarryoverIgnored([task.id], false)}>
                  恢复顺延
                </Button>
              </div>
            )}
            {isEvent && task.date && (
              <p className="text-[12.5px] text-muted-foreground">
                {upcoming ? `${mdLabel(task.date)} ${task.time || ALL_DAY_NOTICE_TIME} 提醒一次，无需完成。`
                  : "已记入日历，无需勾选完成。"}
                {task.items.length > 0 && "转回待办可查看原有子任务。"}
                {noticeStatus === "disabled" && upcoming && (
                  <button type="button" onClick={() => void enablePlannerNotices()}
                    className="touch-target text-primary font-medium underline cursor-pointer">开启系统通知</button>
                )}
              </p>
            )}
          </div>
        )}
        <div className="space-y-2">
          <textarea
            ref={titleRef}
            id="d-title"
            rows={1}
            value={task.title}
            placeholder={isEvent ? "写下事件名称" : "写下要做的事"}
            aria-label={isEvent ? "事件名称" : "任务标题"}
            onChange={(e) =>
              updateTask(task.id, { title: e.target.value.replace(/\n/g, " ") })
            }
            className="w-full resize-none bg-transparent text-[19px] font-semibold leading-snug text-foreground placeholder:text-[var(--ic-tertiary)] focus:outline-none"
          />
          <textarea
            rows={3}
            value={task.notes}
            placeholder={isEvent ? "添加事件备注" : "添加备注或步骤说明"}
            aria-label={isEvent ? "事件备注" : "任务备注"}
            onChange={(e) => updateTask(task.id, { notes: e.target.value })}
            className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-muted-foreground placeholder:text-[var(--ic-tertiary)] focus:outline-none"
          />
        </div>

        {/* Subtasks */}
        {!isEvent && <section aria-label="子任务" className="space-y-2">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-muted-foreground">
            <span>子任务</span>
            {task.items.length > 0 && (
              <span className="tabular-nums font-normal">
                {itemsDone}/{task.items.length}
              </span>
            )}
          </div>
          <ul className="divide-y divide-border">
            {task.items.map((it) => (
              <li key={it.id} className="group flex items-center gap-2.5 py-2 pointer-coarse:gap-1 pointer-coarse:py-0">
                <TaskCheckbox
                  size="sm"
                  className="touch-target pointer-coarse:-ml-3"
                  checked={it.done}
                  aria-label={`完成子任务：${it.text}`}
                  onCheckedChange={() =>
                    updateTask(task.id, {
                      items: task.items.map((x) =>
                        x.id === it.id ? { ...x, done: !x.done } : x
                      ),
                    })
                  }
                />
                <input
                  value={it.text}
                  aria-label="子任务内容"
                  onChange={(e) =>
                    updateTask(task.id, {
                      items: task.items.map((x) =>
                        x.id === it.id ? { ...x, text: e.target.value } : x
                      ),
                    })
                  }
                  className={cn(
                    "min-w-0 flex-1 bg-transparent text-[13.5px] focus:outline-none",
                    it.done && "line-through text-muted-foreground"
                  )}
                />
                <button
                  type="button"
                  aria-label={`删除子任务：${it.text}`}
                  onClick={() =>
                    updateTask(task.id, {
                      items: task.items.filter((x) => x.id !== it.id),
                    })
                  }
                  className="touch-target opacity-0 pointer-coarse:opacity-100 group-hover:opacity-100 focus:opacity-100 h-6 w-6 grid place-items-center rounded-[5px] text-muted-foreground hover:bg-[var(--ic-hover)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2 pt-1 text-muted-foreground">
            <Plus className="h-4 w-4 shrink-0" />
            <input
              value={newSub}
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  addSubtask();
                }
              }}
              placeholder="添加子任务，回车确认"
              aria-label="添加子任务"
              className="flex-1 bg-transparent py-1 text-[13.5px] text-foreground placeholder:text-[var(--ic-tertiary)] focus:outline-none"
            />
          </div>
        </section>}

        {/* Tags */}
        <section aria-label="标签" className="space-y-2">
          <div className="text-[12.5px] font-semibold text-muted-foreground">标签</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {task.tags.map((g, idx) => {
              const variants = ["lavender", "cream", "ice", "blush", "mint"] as const;
              return (
                <Badge key={g} variant={variants[idx % variants.length]}>
                  #{g}
                  <button
                    type="button"
                    aria-label={`移除标签 ${g}`}
                    onClick={() =>
                      updateTask(task.id, {
                        tags: task.tags.filter((x) => x !== g),
                      })
                    }
                    className="ml-0.5 hover:opacity-70 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              );
            })}
            <input
              value={newTag}
              list="rike-tag-options"
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  addTag();
                }
              }}
              placeholder="+ 标签"
              aria-label="添加标签"
              className="w-24 rounded-[6px] bg-transparent px-2 py-1 text-[13px] text-foreground placeholder:text-[var(--ic-tertiary)] focus:outline-none focus:bg-muted/50"
            />
            <datalist id="rike-tag-options">
              {allTags
                .filter((g) => !task.tags.includes(g))
                .map((g) => (
                  <option key={g} value={g} />
                ))}
            </datalist>
          </div>
        </section>
      </div>

      {/* Footer: List + Section selectors */}
      <footer className="flex flex-wrap items-center gap-2 px-4 py-3 border-t border-border shrink-0">
        <Select
          value={task.list}
          onValueChange={(nextListId) => {
            const target = listOf(nextListId);
            updateTask(
              task.id,
              { list: nextListId, section: target.sections[0] ?? null },
              { toastMsg: `移到了「${target.name}」` }
            );
          }}
        >
          <SelectTrigger className="h-8 text-[12.5px] shadow-none border border-border">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={INBOX_LIST.id}>
              {INBOX_LIST.emoji} {INBOX_LIST.name}
            </SelectItem>
            {lists.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.emoji} {l.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {list.sections.length > 0 && (
          <Select
            value={task.section || "__none__"}
            onValueChange={(val) =>
              updateTask(task.id, { section: val === "__none__" ? null : val })
            }
          >
            <SelectTrigger className="h-8 text-[12.5px] shadow-none border border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {list.sections.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
              <SelectItem value="__none__">未分组</SelectItem>
            </SelectContent>
          </Select>
        )}

        <span className="ml-auto text-[12px] text-[var(--ic-tertiary)] tabular-nums">
          创建于 {mdLabel(task.created)}
        </span>
      </footer>
    </div>
  );
}

/* ================= Habit Detail ================= */

function HabitDetailContent({ habit }: { habit: Habit }) {
  const ui = usePlannerStore((s) => s.ui);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const setUI = usePlannerStore((s) => s.setUI);
  const toggleHabitHeatmapDay = usePlannerStore((s) => s.toggleHabitHeatmapDay);
  const deleteHabit = usePlannerStore((s) => s.deleteHabit);

  const [y, mo] = ui.hmMonth.split("-").map(Number);
  const first = new Date(y, mo - 1, 1);
  const dim = new Date(y, mo, 0).getDate();
  const off = (first.getDay() + 6) % 7;
  const td = todayISO();
  const isCurMonth = ui.hmMonth === td.slice(0, 7);

  let doneN = 0;
  let elapsed = 0;
  const dayCells = Array.from({ length: dim }, (_, idx) => {
    const d = idx + 1;
    const ds = `${y}-${pad(mo)}-${pad(d)}`;
    const count = habit.log[ds] ?? 0;
    const frac = Math.min(1, count / habit.target);
    const future = ds > td;
    if (!future) {
      elapsed++;
      if (frac >= 1) doneN++;
    }
    const progress = habit.target > 1 ? `，${count}/${habit.target}${habit.unit || "次"}` : "";
    const label = `${mo}月${d}日，${frac >= 1 ? "已完成" : "未完成"}${progress}`;
    return { d, ds, frac, label, future, isToday: ds === td };
  });

  const st = habitStreak(habit);
  const rate = elapsed ? Math.round((doneN / elapsed) * 100) : 0;

  const shiftHm = (dir: -1 | 1) => {
    const next = new Date(y, mo - 1 + dir, 1);
    setUI({ hmMonth: iso(next).slice(0, 7) });
  };

  return (
    <div className="flex h-full flex-col bg-card overflow-y-auto">
      {/* Mint Hero Band */}
      <div className="relative bg-[var(--ic-band)] pt-3 pb-4 px-4">
        <div className="flex items-center justify-between mb-2">
          <span className="min-w-0 truncate text-[13px] font-medium text-foreground">
            {habit.emoji} 习惯记录
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              className="touch-target"
              aria-label="编辑习惯"
              title="编辑习惯"
              aria-haspopup="dialog"
              onClick={() => setDialog({ kind: "habit-edit", id: habit.id })}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="touch-target"
              aria-label="删除这个习惯"
              title="删除"
              onClick={() => deleteHabit(habit.id)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="touch-target"
              aria-label="关闭"
              title="关闭"
              onClick={() => setUI({ habitSel: null })}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex justify-center">
          <ContourDrawing
            variant="habit"
            onMintBand
            className="h-[116px] w-[176px]"
          />
        </div>
      </div>

      {/* Full-bleed 4px Teal Progress Line */}
      <div className="h-1 w-full bg-border">
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${rate}%` }}
        />
      </div>

      <div className="p-5 space-y-5">
        <div>
          <h2 className="text-[22px] leading-tight text-foreground [overflow-wrap:anywhere]">
            <span className="font-semibold">{habit.name}</span>
            {habit.target > 1 && (
              <span className="font-light text-muted-foreground ml-1.5 text-[16px]">
                每天 {habit.target} {habit.unit || "次"}
              </span>
            )}
          </h2>
          {habit.note && (
            <p className="mt-1 text-[13.5px] text-muted-foreground [overflow-wrap:anywhere]">{habit.note}</p>
          )}
        </div>

        {/* 2x2 Pastel Stat Tiles */}
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-[6px] bg-[var(--pastel-lavender)] px-3.5 py-3 shadow-[var(--shadow-card)]">
            <dt className="text-[12.5px] font-medium text-muted-foreground">累计打卡</dt>
            <dd className="mt-1 text-[22px] font-bold text-foreground tabular-nums leading-none">
              {habitTotal(habit)}
              <span className="ml-1 text-[14px] font-light text-muted-foreground">天</span>
            </dd>
          </div>
          <div className="rounded-[6px] bg-[var(--pastel-cream)] px-3.5 py-3 shadow-[var(--shadow-card)]">
            <dt className="text-[12.5px] font-medium text-muted-foreground">当前连续</dt>
            <dd className="mt-1 text-[22px] font-bold text-foreground tabular-nums leading-none">
              {st}
              <span className="ml-1 text-[14px] font-light text-muted-foreground">天</span>
            </dd>
          </div>
          <div className="rounded-[6px] bg-[var(--pastel-ice)] px-3.5 py-3 shadow-[var(--shadow-card)]">
            <dt className="text-[12.5px] font-medium text-muted-foreground">最长连续</dt>
            <dd className="mt-1 text-[22px] font-bold text-foreground tabular-nums leading-none">
              {habitLongest(habit)}
              <span className="ml-1 text-[14px] font-light text-muted-foreground">天</span>
            </dd>
          </div>
          <div className="rounded-[6px] bg-[var(--pastel-blush)] px-3.5 py-3 shadow-[var(--shadow-card)]">
            <dt className="text-[12.5px] font-medium text-muted-foreground">
              {isCurMonth ? "本月" : `${mo}月`}完成率
            </dt>
            <dd className="mt-1 text-[22px] font-bold text-foreground tabular-nums leading-none">
              {rate}
              <span className="ml-0.5 text-[14px] font-light text-muted-foreground">%</span>
            </dd>
          </div>
        </dl>

        {/* Monthly Heatmap */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="上个月"
              onClick={() => shiftHm(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-[14px] font-semibold text-foreground tabular-nums">
              {y}年{mo}月
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="下个月"
              disabled={isCurMonth}
              onClick={() => shiftHm(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEK_MON_FIRST.map((w) => (
              <span key={w} className="text-[11px] font-medium text-muted-foreground">
                {w}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: off }).map((_, i) => (
              <span key={`empty-${i}`} />
            ))}
            {dayCells.map((c) => (
              <button
                key={c.ds}
                type="button"
                disabled={c.future}
                aria-label={c.label}
                title={c.label}
                style={c.frac > 0 && c.frac < 1 ? {
                  backgroundColor: `color-mix(in srgb, var(--primary) ${12 + 48 * c.frac}%, var(--muted))`,
                } : undefined}
                onClick={() => habit.target > 1
                  ? setDialog({ kind: "habit-count", id: habit.id, day: c.ds })
                  : toggleHabitHeatmapDay(habit.id, c.ds)}
                className={cn(
                  "aspect-square rounded-[5px] text-[12px] tabular-nums transition-all cursor-pointer",
                  c.frac >= 1
                    ? "bg-primary text-primary-foreground font-semibold"
                    : c.frac > 0
                      ? "bg-[var(--ic-teal-soft)] text-foreground font-medium"
                      : "bg-muted text-muted-foreground hover:bg-[var(--ic-hover)]",
                  c.isToday && "shadow-[inset_0_0_0_1.5px_var(--ic-ink)] font-semibold",
                  c.future && "bg-transparent opacity-35 cursor-default"
                )}
              >
                {c.d}
              </button>
            ))}
          </div>
          <p className="text-[12px] text-muted-foreground">
            {habit.target > 1
              ? "点日期查看或修改当天的实际次数。"
              : "点日期补打卡，再点取消。"}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ================= Unified Detail Panel ================= */

export function DetailPanel() {
  const location = useLocation();
  const task = usePlannerStore((s) => s.taskOf(s.ui.sel));
  const habit = usePlannerStore((s) => s.habitOf(s.ui.habitSel));

  if (location.pathname.startsWith("/habits")) {
    return habit ? <HabitDetailContent key={habit.id} habit={habit} /> : null;
  }
  return task ? <TaskDetailContent key={task.id} task={task} /> : null;
}
