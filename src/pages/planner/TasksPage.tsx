import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDroppable } from "@dnd-kit/core";
import {
  ArrowUpDown,
  Bell,
  BellPlus,
  Calendar,
  Check,
  ChevronDown,
  FileText,
  Flag,
  GanttChart,
  Kanban,
  List as ListIcon,
  ListChecks,
  Menu,
  MoreHorizontal,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AnniversaryIcon } from "@/components/planner/AnniversaryIcon";
import { projectAnniversaries } from "@/lib/anniversaries";
import { TaskDateButton } from "@/components/planner/TaskDateButton";
import { useNoticeStatus } from "@/components/planner/PlannerNotices";
import { enablePlannerNotices } from "@/adapters/plannerNotices";
import { BUILTIN_FILTERS, usePlannerStore } from "@/stores/plannerStore";
import {
  TaskDragHandleButton,
  useTaskDraggable,
  type PlannerDropTargetData,
} from "@/components/planner/PlannerDndContext";
import {
  INBOX_LIST,
  isOpenTodo,
  PRI_LABELS,
  type SortMode,
  type Task,
  type TaskList,
} from "@/types/domain";
import {
  ALL_DAY_NOTICE_TIME,
  WEEK_CN,
  addDays,
  coversDate,
  dateText,
  dayWord,
  iso,
  isoWeek,
  lunar,
  mdLabel,
  parseISO,
  parseQuick,
  shouldCarryOver,
  spanDays,
  todayISO,
  whenLabel,
  type QuickContext,
} from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TaskCheckbox } from "@/components/ui/checkbox";
import { SegmentedControl } from "@/components/ui/segmented";
import { ScreenTitle } from "@/components/ui/screen-title";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ContourDrawing } from "@/components/contour/ContourDrawing";

interface TaskGroup {
  key: string;
  title: string;
  sub?: string;
  tasks: Task[];
  always?: boolean;
  done?: boolean;
  late?: boolean;
  defaultCollapsed?: boolean;
  section?: string | null;
  listId?: string;
  dropDate?: string;
  dropSection?: string;
  empty?: string;
}

function sortTasks(arr: Task[], sortMode: SortMode): Task[] {
  const a = [...arr];
  const time = (task: Task) => task.time || (task.kind === "event" && !task.anniversary ? ALL_DAY_NOTICE_TIME : "99");
  const byTime = (x: Task, y: Task) =>
    (x.date || "9999").localeCompare(y.date || "9999") ||
    time(x).localeCompare(time(y)) ||
    y.pri - x.pri ||
    x.order - y.order;
  if (sortMode === "pri") return a.sort((x, y) => y.pri - x.pri || byTime(x, y));
  if (sortMode === "title")
    return a.sort((x, y) => x.title.localeCompare(y.title, "zh"));
  return a.sort(byTime);
}

function EventIcon({ onSelect }: { onSelect: () => void }) {
  return (
    <button type="button" onClick={onSelect} aria-label="查看事件" title="事件，无需完成"
      className="touch-target grid size-6 shrink-0 place-items-center cursor-pointer">
      <span className="grid size-5 place-items-center rounded-[5px] bg-[var(--pastel-cream)]">
        <Bell className="size-3.5 text-foreground" />
      </span>
    </button>
  );
}

function DraggableTaskRow({
  task,
  selected,
  when,
  list,
  showList,
  onToggle,
  onSelect,
  onIgnore,
}: {
  task: Task;
  selected: boolean;
  when: { text: string; late: boolean };
  list: TaskList;
  showList: boolean;
  onToggle: () => void;
  onSelect: () => void;
  onIgnore?: () => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useTaskDraggable(
    `list-task:${task.id}`,
    task.id,
    Boolean(task.anniversary)
  );
  const wrapDate = onIgnore && spanDays(task) > 1;

  return (
    <li
      ref={setNodeRef}
      className={cn(
        "task-entry group flex items-center gap-2.5 min-h-[52px] px-3 py-2 rounded-[8px] bg-card shadow-[var(--shadow-card)] transition-all pointer-coarse:gap-0 pointer-coarse:pl-0 pointer-coarse:pr-1",
        wrapDate && "max-sm:grid max-sm:grid-cols-[auto_auto_minmax(0,1fr)_auto]",
        selected && "ic-selected",
        isDragging && "opacity-40"
      )}
    >
      {!task.anniversary && <TaskDragHandleButton
        title={task.title}
        attributes={attributes}
        listeners={listeners}
        className="touch-target opacity-55 group-hover:opacity-100 focus-visible:opacity-100"
      />}
      {task.anniversary ? <AnniversaryIcon kind={task.anniversaryKind} className="mx-1 size-5" />
        : task.kind === "event" ? <EventIcon onSelect={onSelect} /> : <TaskCheckbox
        className="touch-target"
        checked={task.done}
        priority={task.pri}
        aria-label={`${task.done ? "标记为未完成" : "完成"}：${task.title}`}
        onCheckedChange={onToggle}
      />}
      <button
        type="button"
        onClick={onSelect}
        className="min-w-0 flex-1 text-left cursor-pointer py-0.5 pointer-coarse:min-h-11"
      >
        <div
          className={cn(
            "text-[15px] leading-snug truncate",
            selected
              ? "font-semibold text-foreground"
              : "font-normal text-foreground",
            task.done && "text-muted-foreground"
          )}
        >
          {task.title || "未命名任务"}
        </div>
        {((task.kind !== "event" && task.items.length > 0) ||
          task.notes ||
          task.tags.length > 0 ||
          showList) && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-muted-foreground">
            {showList && (
              <span>
                {list.emoji} {list.name}
              </span>
            )}
            {task.kind !== "event" && task.items.length > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <ListChecks className="h-3.5 w-3.5" />
                {task.items.filter((i) => i.done).length}/{task.items.length}
              </span>
            )}
            {task.notes && (
              <span className="inline-flex items-center" title="有备注">
                <FileText className="h-3.5 w-3.5" />
              </span>
            )}
            {task.tags.map((g) => (
              <span key={g} className="text-foreground/75">
                #{g}
              </span>
            ))}
          </div>
        )}
      </button>
      <TaskDateButton
        task={task}
        when={when}
        className={wrapDate ? "max-sm:row-start-2 max-sm:col-start-3 max-sm:col-end-5 max-sm:justify-self-start max-sm:max-w-full" : undefined}
      />
      {onIgnore && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="touch-target shrink-0"
          aria-label={`忽略顺延：${task.title || "未命名任务"}，${when.text}`}
          title="忽略这条顺延，保留原待办"
          onClick={onIgnore}
        >
          <X className="size-4" />
        </Button>
      )}
    </li>
  );
}

function CarryoverActions({ tasks }: { tasks: Task[] }) {
  const setCarryoverIgnored = usePlannerStore((s) => s.setCarryoverIgnored);
  const moveLateToToday = usePlannerStore((s) => s.moveLateToToday);
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1">
      <Button type="button" variant="ghost" size="sm" className="touch-target px-1.5 sm:px-2.5"
        title="忽略这组顺延，保留原待办"
        onClick={() => setCarryoverIgnored(tasks.map((task) => task.id), true)}>
        忽略全部
      </Button>
      <Button type="button" variant="ghost" size="sm" className="touch-target px-1.5 text-foreground sm:px-2.5"
        onClick={moveLateToToday}>
        都挪到今天
      </Button>
    </div>
  );
}

function DroppableListSection({
  group,
  collapsed,
  onToggleCollapse,
  children,
}: {
  group: TaskGroup;
  collapsed: boolean;
  onToggleCollapse: () => void;
  children: React.ReactNode;
}) {
  const dropData: PlannerDropTargetData | undefined = group.dropDate
    ? { kind: "task-group-date", date: group.dropDate }
    : group.dropSection !== undefined && group.listId
      ? {
          kind: "task-section",
          listId: group.listId,
          section: group.dropSection || null,
        }
      : undefined;

  const { setNodeRef, isOver } = useDroppable({
    id: `list-group:${group.key}`,
    data: dropData,
    disabled: !dropData,
  });

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "rounded-[8px] transition-colors",
        isOver && "drop-highlight p-2 -m-2"
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 mb-2.5 px-0.5 pointer-coarse:mb-1">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={onToggleCollapse}
          className="touch-target inline-flex items-center gap-1.5 text-[15px] font-semibold text-foreground hover:opacity-80 cursor-pointer"
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 text-muted-foreground transition-transform",
              collapsed && "-rotate-90"
            )}
          />
          <span className={cn(group.late && "text-destructive")}>{group.title}</span>
          {group.sub && (
            <span className="text-[13px] font-normal text-muted-foreground">
              {group.sub}
            </span>
          )}
          <span className="text-[13px] font-normal text-muted-foreground tabular-nums">
            {group.tasks.length}
          </span>
        </button>

        {group.late && <CarryoverActions tasks={group.tasks} />}
      </div>
      {children}
    </section>
  );
}

function DraggableKanbanCard({
  task,
  selected,
  when,
  onToggle,
  onSelect,
}: {
  task: Task;
  selected: boolean;
  when: { text: string; late: boolean };
  onToggle: () => void;
  onSelect: () => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useTaskDraggable(
    `kanban-task:${task.id}`,
    task.id,
    Boolean(task.anniversary)
  );

  return (
    <li
      ref={setNodeRef}
      className={cn(
        "rounded-[8px] bg-card p-2.5 shadow-[var(--shadow-card)] flex items-start gap-2 transition-all pointer-coarse:items-center pointer-coarse:gap-0 pointer-coarse:p-1",
        selected && "ic-selected",
        isDragging && "opacity-40"
      )}
    >
      {task.anniversary ? <AnniversaryIcon kind={task.anniversaryKind} className="size-4" />
        : task.kind === "event" ? <EventIcon onSelect={onSelect} /> : <TaskCheckbox
        size="sm"
        checked={task.done}
        priority={task.pri}
        aria-label={`${task.done ? "标记为未完成" : "完成"}：${task.title}`}
        className="touch-target mt-0.5 pointer-coarse:mt-0"
        onCheckedChange={onToggle}
      />}
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onSelect}
          className="w-full text-left cursor-pointer text-[14px] font-medium text-foreground leading-snug break-words pointer-coarse:min-h-11"
        >
          {task.title || "未命名任务"}
        </button>
        <TaskDateButton task={task} when={when} />
      </div>
      {!task.anniversary && <TaskDragHandleButton
        title={task.title}
        attributes={attributes}
        listeners={listeners}
        className="touch-target mt-0.5 pointer-coarse:mt-0"
      />}
    </li>
  );
}

function DroppableKanbanColumn({
  group,
  listId,
  pastel,
  sortedTasks,
  selectedTaskId,
  td,
  draftValue,
  onDraftChange,
  onDraftSubmit,
  onToggleTask,
  onSelectTask,
}: {
  group: TaskGroup;
  listId: string;
  pastel: string;
  sortedTasks: Task[];
  selectedTaskId: string | null;
  td: string;
  draftValue: string;
  onDraftChange: (v: string) => void;
  onDraftSubmit: () => void;
  onToggleTask: (id: string) => void;
  onSelectTask: (id: string) => void;
}) {
  const dropData: PlannerDropTargetData = {
    kind: "task-section",
    listId,
    section: group.section ?? null,
  };
  const { setNodeRef, isOver } = useDroppable({
    id: `kanban-col:${group.key}`,
    data: dropData,
  });

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "kanban-column w-[min(280px,78vw)] shrink-0 rounded-[8px] p-3 space-y-2.5 transition-shadow",
        `pastel-${pastel}`,
        isOver && "ic-selected"
      )}
    >
      <header className="flex items-center justify-between px-1">
        <h2 className="text-[14px] font-semibold text-foreground">{group.title}</h2>
        <span className="text-[12px] text-muted-foreground tabular-nums">
          {group.tasks.length}
        </span>
      </header>

      <ul className="space-y-2 min-h-[12px]">
        {sortedTasks.map((t) => (
          <DraggableKanbanCard
            key={t.id}
            task={t}
            selected={selectedTaskId === t.id}
            when={whenLabel(t, td)}
            onToggle={() => onToggleTask(t.id)}
            onSelect={() => onSelectTask(t.id)}
          />
        ))}
      </ul>

      <input
        value={draftValue}
        onChange={(e) => onDraftChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            onDraftSubmit();
          }
        }}
        placeholder="+ 添加任务"
        aria-label={`添加任务到${group.title}`}
        className="touch-target w-full h-9 rounded-[6px] bg-card/75 px-2.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:bg-card focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
      />
    </section>
  );
}

export function TasksPage() {
  const noticeStatus = useNoticeStatus();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tasks = usePlannerStore((s) => s.tasks);
  const lists = usePlannerStore((s) => s.lists);
  const ui = usePlannerStore((s) => s.ui);
  const listOf = usePlannerStore((s) => s.listOf);
  const setUI = usePlannerStore((s) => s.setUI);
  const setMobileDrawerOpen = usePlannerStore((s) => s.setMobileDrawerOpen);
  const addTaskFromQuick = usePlannerStore((s) => s.addTaskFromQuick);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const toggleTask = usePlannerStore((s) => s.toggleTask);
  const setCarryoverIgnored = usePlannerStore((s) => s.setCarryoverIgnored);
  const addSection = usePlannerStore((s) => s.addSection);
  const deleteList = usePlannerStore((s) => s.deleteList);
  const dragging = usePlannerStore((s) => Boolean(s.activeDragTaskId));

  const [quickInput, setQuickInput] = useState("");
  const [colDrafts, setColDrafts] = useState<Record<string, string>>({});
  const [newSecName, setNewSecName] = useState("");

  const paramView = searchParams.get("view");
  const searching = ui.view === "search" && Boolean(ui.search.trim());
  const requestedView = searching ? "search" : paramView || ui.view;
  const wantsList = requestedView.startsWith("list:");
  const activeList = wantsList ? lists.find((l) => l.id === requestedView.slice(5)) : null;
  const effectiveView = wantsList && !activeList ? "inbox" : requestedView;

  // Keep store ui.view synchronized with ?view= query param
  useEffect(() => {
    if (searching) return;
    if (paramView && paramView !== effectiveView) {
      navigate("/tasks?view=inbox", { replace: true });
    }
    if (effectiveView !== ui.view) {
      setUI({ view: effectiveView });
    } else if (!paramView && ui.view === "search") {
      setUI({ view: ui.prevView || "today", search: "" });
    }
  }, [paramView, effectiveView, searching, ui.view, ui.prevView, setUI, navigate]);

  const td = todayISO();
  const openTasks = useMemo(() => tasks.filter(isOpenTodo), [tasks]);
  const doneTasks = useMemo(() => tasks.filter((t) => t.kind !== "event" && t.done), [tasks]);
  const openTask = usePlannerStore((s) => s.openTask);
  const events = useMemo(() => projectAnniversaries(tasks.filter((t) => t.kind === "event"), td, "tasks"), [tasks, td]);

  const viewInfo = useMemo(() => {
    const v = effectiveView;
    const lateTasks = openTasks.filter((t) => shouldCarryOver(t, td));
    const lateGroup: TaskGroup = {
      key: "late",
      title: "顺延过来的",
      tasks: lateTasks,
      late: true,
    };
    const doneGroup = (ts: Task[], key: string): TaskGroup => ({
      key: `done:${key}`,
      title: "已完成",
      tasks: ts,
      done: true,
      defaultCollapsed: true,
    });

    if (v === "today") {
      // Use exactly the tasks shown below, including overdue work but never
      // counting a multi-day task completed on a previous day a second time.
      const current = openTasks.filter((t) => !t.carryoverIgnored && coversDate(t, td));
      const todayEvents = events.filter((t) => coversDate(t, td));
      const completed = doneTasks.filter((t) => t.doneAt === td);
      const total = current.length + lateTasks.length + completed.length;
      const summary = [
        completed.length && `已完成 ${completed.length} 件`,
        current.length && `${current.length} 件进行中`,
        lateTasks.length && `${lateTasks.length} 件逾期待处理`,
      ].filter(Boolean).join("，");
      return {
        todayStats: {
          pct: total ? Math.floor((completed.length / total) * 100) : 0,
          label: !total
            ? todayEvents.length ? `今天有 ${todayEvents.length} 项事件，无待办` : "今天还没有安排"
            : completed.length === total
              ? `今天的 ${total} 件都完成了`
              : summary,
        },
        bold: "今日",
        light: "安排",
        hideToday: true,
        showList: true,
        sortable: true,
        ctx: { date: td } as QuickContext,
        placeholder: "添加今天的任务，如 9点买菜",
        groups: [
          lateGroup,
          {
            key: "today",
            title: "今天进行中",
            tasks: current,
            always: (total === 0 && !todayEvents.length) || dragging,
            dropDate: td,
            empty: dragging
              ? "拖到这里，安排到今天"
              : "在上方写下第一件事。输入「整理衣柜 持续3天」可以创建跨日任务。",
          },
          { key: "today-events", title: "今日事件", tasks: todayEvents },
          {
            key: "done-today",
            title: "今天完成的",
            tasks: completed,
            done: true,
            defaultCollapsed: false,
          },
        ] as TaskGroup[],
      };
    }

    if (v === "events") {
      return {
        bold: "事件", light: "", hideToday: false, showList: true, sortable: false,
        ctx: null, placeholder: "",
        groups: [
          { key: "events:current", title: "今天及以后", always: true, empty: "还没有事件。",
            tasks: events.filter((t) => (t.endDate || t.date || "") >= td) },
          { key: "events:past", title: "往日事件", defaultCollapsed: true,
            tasks: events.filter((t) => (t.endDate || t.date || "") < td) },
        ] as TaskGroup[],
      };
    }

    if (v === "next7") {
      const dated = [...openTasks.filter((t) => !t.carryoverIgnored), ...events];
      const gs: TaskGroup[] = [lateGroup];
      for (let i = 0; i < 7; i++) {
        const d = iso(addDays(new Date(), i));
        gs.push({
          key: `d:${i}`,
          title:
            i === 0 ? "今天" : i === 1 ? "明天" : WEEK_CN[parseISO(d).getDay()],
          sub: mdLabel(d),
          tasks: dated.filter(
            (t) => t.date === d || (i === 0 && coversDate(t, d))
          ),
          always: i === 0,
          dropDate: d,
        });
      }
      return {
        bold: "最近 7 天",
        light: "日程",
        hideToday: false,
        showList: true,
        sortable: true,
        ctx: { date: td } as QuickContext,
        placeholder: "添加任务，如 周六 9点买菜",
        groups: gs,
      };
    }

    const activeEvents = events.filter((t) => (t.endDate || t.date || "") >= td);
    if (v === "inbox") {
      const inb = openTasks.filter((t) => t.list === "inbox");
      return {
        bold: "收集箱",
        light: "待整理",
        hideToday: false,
        showList: false,
        sortable: true,
        ctx: { list: "inbox" } as QuickContext,
        placeholder: "先记下来，稍后安排",
        groups: [
          {
            key: "inb:nodate",
            title: "还没安排日期",
            tasks: inb.filter((t) => !t.date),
            always: true,
            empty: "想到什么都可以先丢进来。",
          },
          {
            key: "inb:date",
            title: "已安排",
            tasks: inb.filter((t) => Boolean(t.date)),
          },
          { key: "inb:events", title: "事件", tasks: activeEvents.filter((t) => t.list === "inbox") },
          doneGroup(doneTasks.filter((t) => t.list === "inbox"), "inbox"),
        ] as TaskGroup[],
      };
    }

    if (activeList) {
      const l = activeList;
      const lt = [...openTasks, ...activeEvents].filter((t) => t.list === l.id);
      const gs: TaskGroup[] = l.sections.map((sec) => ({
        key: `sec:${l.id}:${sec}`,
        title: sec,
        section: sec,
        listId: l.id,
        tasks: lt.filter((t) => t.section === sec),
        always: true,
        dropSection: sec,
      }));
      const rest = lt.filter((t) => !t.section || !l.sections.includes(t.section));
      if (rest.length > 0 || l.sections.length === 0) {
        gs.push({
          key: `sec:${l.id}:`,
          title: l.sections.length ? "未分组" : "全部任务",
          section: null,
          listId: l.id,
          tasks: rest,
          always: true,
          dropSection: "",
        });
      }
      gs.push(doneGroup(doneTasks.filter((t) => t.list === l.id), l.id));
      return {
        bold: l.name,
        light: "",
        emoji: l.emoji,
        pastel: l.pastel,
        hideToday: false,
        showList: false,
        sortable: true,
        ctx: { list: l.id, section: l.sections[0] ?? null } as QuickContext,
        placeholder: "添加任务到此清单",
        groups: gs,
      };
    }

    if (v.startsWith("f:")) {
      const f =
        BUILTIN_FILTERS.find((x) => x.id === v.slice(2)) ?? BUILTIN_FILTERS[0];
      const matched = openTasks.filter(f.fn);
      const gs: TaskGroup[] = [INBOX_LIST, ...lists].map((l) => ({
        key: `f:${f.id}:${l.id}`,
        title: `${l.emoji} ${l.name}`,
        tasks: matched.filter((t) => t.list === l.id),
      }));
      return {
        bold: f.name,
        light: "筛选",
        emoji: f.emoji,
        hideToday: false,
        showList: false,
        sortable: true,
        ctx: f.ctx(),
        placeholder: "添加任务",
        groups: gs,
      };
    }

    if (v.startsWith("tag:")) {
      const tag = v.slice(4);
      return {
        bold: `#${tag}`,
        light: "",
        hideToday: false,
        showList: true,
        sortable: true,
        ctx: { tags: [tag] } as QuickContext,
        placeholder: "添加任务并沿用此标签",
        groups: [
          {
            key: `tag:${tag}`,
            title: "未完成",
            tasks: openTasks.filter((t) => t.tags.includes(tag)),
            always: true,
          },
          { key: `tag-events:${tag}`, title: "事件", tasks: events.filter((t) => t.tags.includes(tag)) },
          doneGroup(
            doneTasks.filter((t) => t.tags.includes(tag)),
            `tag:${tag}`
          ),
        ] as TaskGroup[],
      };
    }

    if (v === "done") {
      const byDay: Record<string, Task[]> = {};
      for (const t of doneTasks) {
        const k = t.doneAt || td;
        (byDay[k] ||= []).push(t);
      }
      const keys = Object.keys(byDay).sort().reverse();
      return {
        bold: "已完成",
        light: "记录",
        hideToday: false,
        showList: true,
        sortable: false,
        ctx: null,
        placeholder: "",
        groups: keys.map((k) => ({
          key: `dn:${k}`,
          title: dayWord(k),
          tasks: byDay[k],
          done: true,
        })) as TaskGroup[],
      };
    }

    // Search view
    const q = ui.search.trim().toLowerCase();
    const hit = (t: Task) =>
      t.title.toLowerCase().includes(q) ||
      t.notes.toLowerCase().includes(q) ||
      t.items.some((i) => i.text.toLowerCase().includes(q)) ||
      t.tags.some((g) => g.toLowerCase().includes(q));
    return {
      bold: "搜索",
      light: `「${ui.search.trim()}」`,
      hideToday: false,
      showList: true,
      sortable: true,
      ctx: null,
      placeholder: "",
      groups: [
        { key: "q:open", title: "未完成", tasks: openTasks.filter(hit) },
        { key: "q:events", title: "事件", tasks: events.filter(hit) },
        {
          key: "q:done",
          title: "已完成",
          tasks: doneTasks.filter(hit),
          done: true,
        },
      ] as TaskGroup[],
    };
  }, [effectiveView, activeList, ui.search, lists, openTasks, doneTasks, events, td, dragging]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = `${viewInfo.bold}${viewInfo.light} | Theo`;
    }
  }, [viewInfo.bold, viewInfo.light]);

  const boardList = ui.listMode[effectiveView] === "kanban" ? activeList : null;
  const quickPreview = useMemo(() => {
    if (!quickInput.trim() || !viewInfo.ctx) return null;
    return parseQuick(quickInput.trim(), viewInfo.ctx);
  }, [quickInput, viewInfo.ctx]);

  const submitQuick = () => {
    if (!viewInfo.ctx || !quickInput.trim()) return;
    if (addTaskFromQuick(quickInput.trim(), viewInfo.ctx)) {
      setQuickInput("");
    }
  };

  const addEvent = () => {
    const quick = quickPreview ?? parseQuick("", viewInfo.ctx ?? {});
    setDialog({ kind: "calendar-entry", mode: "event", date: quick.date || td, time: quick.time,
      quick, onAdded: () => setQuickInput("") });
  };

  const todayStats = viewInfo.todayStats;
  const now = new Date();
  const lu = lunar(now);

  return (
    <div className="h-full overflow-y-auto safe-scroll-pad">
      <div
        className={cn(
          "mx-auto px-4 sm:px-7 pt-5 sm:pt-6",
          !boardList && "max-w-[820px] pb-32 md:pb-20"
        )}
      >
        {/* Header: Today Hero Card vs Standard Screen Header */}
        {todayStats ? (
          <Card className="day-header p-5 sm:p-[22px] mb-5">
            <div className="flex items-start justify-between gap-4">
              <div className="day-info min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="touch-target pointer-coarse:-ml-3 md:hidden"
                    aria-label="打开清单导航"
                    onClick={() => setMobileDrawerOpen(true)}
                  >
                    <Menu className="h-5 w-5" />
                  </Button>
                  <ScreenTitle bold="今日" light="安排" />
                </div>
                <p className="text-[14px] text-muted-foreground">
                  <span>{now.getMonth() + 1}月{now.getDate()}日 {WEEK_CN[now.getDay()]}</span>
                  {lu && <span> · 农历{lu.month}{lu.day}</span>}<span> · 第 {isoWeek(now)} 周</span>
                </p>
                {/* 4px Icemint Teal Progress Line */}
                <div className="day-progress pt-1 max-w-[320px] space-y-1.5">
                  <div
                    role="progressbar"
                    aria-label="今天任务完成进度"
                    aria-valuetext={todayStats.label}
                    aria-valuenow={todayStats.pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1 w-full rounded-[4px] bg-border overflow-hidden"
                  >
                    <div
                      className="h-full rounded-[4px] bg-primary transition-all duration-300"
                      style={{ width: `${todayStats.pct}%` }}
                    />
                  </div>
                  <div className="text-[13px] text-muted-foreground tabular-nums">
                    {todayStats.label}
                  </div>
                </div>
              </div>
              <ContourDrawing
                variant="today"
                className="day-drawing hidden sm:block h-[110px] w-[162px]"
              />
            </div>
          </Card>
        ) : (
          <header className="flex flex-wrap items-center gap-2 max-[360px]:gap-x-1 sm:gap-3 mb-5">
            <Button
              variant="ghost"
              size="icon-sm"
              className="touch-target pointer-coarse:-ml-2 md:hidden"
              aria-label="打开清单导航"
              onClick={() => setMobileDrawerOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <ScreenTitle
              className="max-sm:flex-1 max-[360px]:gap-1.5"
              bold={viewInfo.bold}
              light={viewInfo.light}
              icon={
                viewInfo.emoji ? (
                  <span
                    className={cn(
                      "grid place-items-center h-9 w-9 rounded-[5px] border-[1.2px] border-[var(--ic-ink)] text-[18px]",
                      viewInfo.pastel
                        ? `pastel-${viewInfo.pastel}`
                        : "bg-[var(--pastel-mint)]"
                    )}
                  >
                    {viewInfo.emoji}
                  </span>
                ) : undefined
              }
            />

            <div className="max-sm:contents ml-auto flex flex-wrap items-center gap-2">
              {activeList && (
                <div className="flex items-center gap-2 max-sm:order-last max-sm:basis-full max-sm:justify-between">
                  <SegmentedControl<"list" | "kanban">
                    ariaLabel="显示方式"
                    size="sm"
                    value={boardList ? "kanban" : "list"}
                    onChange={(val) =>
                      setUI((prev) => ({
                        listMode: { ...prev.listMode, [effectiveView]: val },
                      }))
                    }
                    options={[
                      {
                        value: "list",
                        label: "列表",
                        icon: <ListIcon className="h-3.5 w-3.5" />,
                      },
                      {
                        value: "kanban",
                        label: "看板",
                        icon: <Kanban className="h-3.5 w-3.5" />,
                      },
                    ]}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="touch-target"
                    title="在日历时间线按该清单分组查看跨日排期"
                    onClick={() => {
                      const targetId = activeList.id;
                      setUI({ calView: "timeline", tlScope: targetId, sel: null });
                      navigate(
                        `/calendar?view=timeline&scope=${encodeURIComponent(targetId)}`
                      );
                    }}
                  >
                    <GanttChart className="h-3.5 w-3.5 text-primary" />
                    <span>时间线查看</span>
                  </Button>
                </div>
              )}

              {viewInfo.sortable && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="touch-target h-8 w-8"
                      aria-label="排序方式"
                      title="排序方式"
                    >
                      <ArrowUpDown className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {(
                      [
                        ["time", "按日期时间"],
                        ["pri", "按优先级"],
                        ["title", "按标题"],
                      ] as const
                    ).map(([k, label]) => (
                      <DropdownMenuItem
                        key={k}
                        onSelect={() => setUI({ sort: k })}
                        className={cn("touch-target", ui.sort === k && "font-semibold")}
                      >
                        {label}
                        {ui.sort === k && <Check className="ml-auto h-4 w-4" aria-label="已选中" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {activeList && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="touch-target h-8 w-8"
                      aria-label="清单操作"
                      title="清单操作"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() => {
                        deleteList(activeList.id);
                        navigate("/tasks?view=inbox", { replace: true });
                      }}
                      className="touch-target text-destructive focus:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>删除此清单</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </header>
        )}

        {effectiveView === "events" && (
          <div className="mb-5 space-y-3">
            <p className="text-[13px] text-muted-foreground">
              事件无需勾选完成。{noticeStatus === "enabled" ? "本机已开启系统通知。"
                : noticeStatus === "disabled" ? "本机尚未开启系统通知。" : ""}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button id="add-event" className="touch-target" onClick={addEvent}><BellPlus className="size-4" />添加事件</Button>
              {noticeStatus === "disabled" && <Button variant="outline" className="touch-target"
                onClick={() => void enablePlannerNotices()}>开启系统通知</Button>}
            </div>
          </div>
        )}

        {/* Quick Add Bar */}
        {viewInfo.ctx && (
          <div className="mb-5 pointer-coarse:mb-3">
            <div className="quick-entry flex items-center gap-2.5 min-h-12 px-4 py-1 rounded-[8px] bg-card shadow-[var(--shadow-card)] focus-within:shadow-[inset_0_0_0_1.5px_var(--ic-ink)] transition-shadow pointer-coarse:pr-1 pointer-coarse:pl-3">
              <Plus className="h-4 w-4 text-primary shrink-0" strokeWidth={2.4} />
              <input
                id="rike-quick"
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submitQuick();
                  } else if (e.key === "Escape" && quickInput) {
                    setQuickInput("");
                  }
                }}
                placeholder={viewInfo.placeholder}
                aria-label="快速添加任务"
                className="touch-target flex-1 min-w-0 bg-transparent text-[15px] text-foreground placeholder:text-[var(--ic-tertiary)] focus:outline-none!"
              />
              <button type="button" onClick={addEvent} aria-label="添加事件" title="添加事件"
                className="touch-target inline-flex shrink-0 items-center gap-1 rounded-[6px] px-1.5 py-1 text-[13px] text-muted-foreground hover:bg-muted cursor-pointer">
                <BellPlus className="size-4" /><span className={cn(quickInput.trim() && "max-sm:hidden")}>事件</span>
              </button>
              {quickInput.trim() ? (
                <Button size="sm" className="touch-target" disabled={!quickPreview?.title} onClick={submitQuick}>
                  添加
                </Button>
              ) : (
                <kbd className="hidden sm:inline-flex h-5 items-center rounded-[4px] border border-border px-1.5 text-[11px] text-muted-foreground">
                  N
                </kbd>
              )}
            </div>
            {quickPreview && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1 max-sm:gap-1 max-sm:px-0 max-sm:[&>span]:px-1.5 max-sm:[&>span]:text-xs">
                {quickPreview.date && (
                  <Badge variant="mint">
                    <Calendar className="h-3 w-3" />
                    {dateText(
                      quickPreview.date,
                      quickPreview.endDate,
                      quickPreview.time,
                      60
                    )}
                  </Badge>
                )}
                {quickPreview.pri > 0 && (
                  <Badge variant="blush">
                    <Flag
                      className="h-3 w-3"
                      style={{ color: `var(--pri-${quickPreview.pri})` }}
                    />
                    {PRI_LABELS[quickPreview.pri]}
                  </Badge>
                )}
                {quickPreview.tags.map((g) => (
                  <Badge key={g} variant="lavender">
                    #{g}
                  </Badge>
                ))}
                <Badge variant="cream">
                  {listOf(quickPreview.list).emoji} {listOf(quickPreview.list).name}
                  {quickPreview.section ? ` / ${quickPreview.section}` : ""}
                </Badge>
                <span className={cn("text-[12px] text-muted-foreground ml-1", quickPreview.title && "hidden md:inline")}>
                  {quickPreview.title ? "回车添加" : "还差任务名"}
                </span>
              </div>
            )}
          </div>
        )}

        {/* List Mode */}
        {!boardList && (
          <div className="space-y-6 pointer-coarse:space-y-4">
            {viewInfo.groups
              .filter((g) => g.tasks.length > 0 || g.always)
              .map((g) => {
                const collapsed =
                  ui.collapsed[g.key] ?? Boolean(g.defaultCollapsed);
                const sorted = g.key.startsWith("events:")
                  ? sortTasks(g.tasks, "time")
                  : g.done
                  ? [...g.tasks].sort(
                      (a, b) =>
                        (b.doneAt || "").localeCompare(a.doneAt || "") ||
                        b.order - a.order
                    )
                  : sortTasks(g.tasks, ui.sort);

                return (
                  <DroppableListSection
                    key={g.key}
                    group={g}
                    collapsed={collapsed}
                    onToggleCollapse={() =>
                      setUI((prev) => ({
                        collapsed: { ...prev.collapsed, [g.key]: !collapsed },
                      }))
                    }
                  >
                    {!collapsed &&
                      (sorted.length > 0 ? (
                        <ul className="task-list space-y-2.5">
                          {sorted.map((t) => {
                            const w =
                              viewInfo.hideToday &&
                              t.kind !== "event" &&
                              t.date === td &&
                              !t.endDate &&
                              !t.time
                                ? { text: "", late: false }
                                : whenLabel(t, td);
                            return (
                              <DraggableTaskRow
                                key={t.id}
                                task={t}
                                selected={ui.sel === t.id}
                                when={w}
                                list={listOf(t.list)}
                                showList={viewInfo.showList}
                                onIgnore={g.late ? () => setCarryoverIgnored([t.id], true) : undefined}
                                onToggle={() => toggleTask(t.id)}
                                onSelect={() => openTask(t.id)}
                              />
                            );
                          })}
                        </ul>
                      ) : (
                        <Card className="p-4 text-[13.5px] text-muted-foreground">
                          {g.empty || "这个分组还是空的。"}
                        </Card>
                      ))}
                  </DroppableListSection>
                );
              })}

            {viewInfo.groups.every((g) => g.tasks.length === 0 && !g.always) && (
              <Card className="p-8 text-center text-[14px] text-muted-foreground">
                这里还没有匹配的任务。
              </Card>
            )}
          </div>
        )}
      </div>

      {/* Kanban Board Mode (Custom Lists) */}
      {boardList && (
        <div
          role="region"
          aria-label="看板列"
          tabIndex={0}
          className="task-board flex items-start gap-4 overflow-x-auto px-4 sm:px-7 pb-2 mb-24"
        >
          {viewInfo.groups
            .filter((g) => !g.done)
            .map((g, idx) => {
              const pastels = [
                "lavender",
                "cream",
                "ice",
                "blush",
                "mint",
              ] as const;
              const colKey = g.section ?? "__none__";
              return (
                <DroppableKanbanColumn
                  key={g.key}
                  group={g}
                  listId={boardList.id}
                  pastel={pastels[idx % pastels.length]}
                  sortedTasks={sortTasks(g.tasks, ui.sort)}
                  selectedTaskId={ui.sel}
                  td={td}
                  draftValue={colDrafts[colKey] || ""}
                  onDraftChange={(val) =>
                    setColDrafts((prev) => ({ ...prev, [colKey]: val }))
                  }
                  onDraftSubmit={() => {
                    const raw = (colDrafts[colKey] || "").trim();
                    if (!raw) return;
                    addTaskFromQuick(raw, {
                      list: boardList.id,
                      section: g.section ?? null,
                    });
                    setColDrafts((prev) => ({ ...prev, [colKey]: "" }));
                  }}
                  onToggleTask={(id) => toggleTask(id)}
                  onSelectTask={openTask}
                />
              );
            })}

          {/* Add New Section Column */}
          <div className="w-[240px] shrink-0 rounded-[8px] border border-dashed border-border p-3">
            <input
              value={newSecName}
              onChange={(e) => setNewSecName(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  newSecName.trim()
                ) {
                  addSection(boardList.id, newSecName);
                  setNewSecName("");
                }
              }}
              placeholder="+ 新分组（回车创建）"
              aria-label="新建分组"
              className="touch-target w-full h-9 rounded-[6px] bg-card px-2.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
