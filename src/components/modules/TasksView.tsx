import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Calendar,
  ChevronDown,
  FileText,
  Flag,
  GanttChart,
  Kanban,
  List as ListIcon,
  ListChecks,
  Menu,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BUILTIN_FILTERS, useAppStore } from "@/store/useAppStore";
import { INBOX_LIST, PRI_LABELS, type SortMode, type Task, type TaskList } from "@/types/domain";
import {
  WEEK_CN,
  addDays,
  coversDate,
  dateText,
  dayWord,
  effectiveEndDate,
  isLate,
  iso,
  isoWeek,
  lunar,
  mdLabel,
  parseISO,
  parseQuick,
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
  dropDate?: string;
  dropSection?: string;
  empty?: string;
  action?: { label: string; onClick: () => void };
}

function sortTasks(arr: Task[], sortMode: SortMode): Task[] {
  const a = [...arr];
  const byTime = (x: Task, y: Task) =>
    (x.date || "9999").localeCompare(y.date || "9999") ||
    (x.time || "99").localeCompare(y.time || "99") ||
    y.pri - x.pri ||
    x.order - y.order;
  if (sortMode === "pri") return a.sort((x, y) => y.pri - x.pri || byTime(x, y));
  if (sortMode === "title") return a.sort((x, y) => x.title.localeCompare(y.title, "zh"));
  return a.sort(byTime);
}

export function TasksView() {
  const {
    data,
    listOf,
    setUI,
    setMobileDrawerOpen,
    openTimelineForList,
    addTaskFromQuick,
    toggleTask,
    updateTask,
    moveLateToToday,
    addSection,
  } = useAppStore();

  const [quickInput, setQuickInput] = useState("");
  const [colDrafts, setColDrafts] = useState<Record<string, string>>({});
  const [newSecName, setNewSecName] = useState("");
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const td = todayISO();
  const openTasks = useMemo(() => data.tasks.filter((t) => !t.done), [data.tasks]);
  const doneTasks = useMemo(() => data.tasks.filter((t) => t.done), [data.tasks]);

  const viewInfo = useMemo(() => {
    const v = data.ui.view;
    const lateTasks = openTasks.filter((t) => isLate(t, td));
    const lateGroup: TaskGroup = {
      key: "late",
      title: "顺延过来的",
      tasks: lateTasks,
      late: true,
      action: lateTasks.length
        ? { label: "都挪到今天", onClick: moveLateToToday }
        : undefined,
    };
    const doneGroup = (ts: Task[], key: string): TaskGroup => ({
      key: `done:${key}`,
      title: "已完成",
      tasks: ts,
      done: true,
      defaultCollapsed: true,
    });

    if (v === "today") {
      return {
        hero: true,
        bold: "今日",
        light: "安排",
        hideToday: true,
        showList: true,
        sortable: true,
        kanban: false,
        list: null as TaskList | null,
        ctx: { date: td } as QuickContext,
        placeholder: "添加到「今天」，如：明天 持续3天 接口联调 #发布 !高",
        groups: [
          lateGroup,
          {
            key: "today",
            title: "今天进行中",
            tasks: openTasks.filter((t) => coversDate(t, td)),
            always: true,
            dropDate: td,
            empty: "今天还空着。在上面写下一件想做的事，或输入「明天 持续3天」创建跨日任务。",
          },
          {
            key: "done-today",
            title: "今天完成的",
            tasks: doneTasks.filter((t) => t.doneAt === td),
            done: true,
            defaultCollapsed: false,
          },
        ] as TaskGroup[],
      };
    }

    if (v === "next7") {
      const gs: TaskGroup[] = [lateGroup];
      for (let i = 0; i < 7; i++) {
        const d = iso(addDays(new Date(), i));
        gs.push({
          key: `d:${i}`,
          title: i === 0 ? "今天" : i === 1 ? "明天" : WEEK_CN[parseISO(d).getDay()],
          sub: mdLabel(d),
          tasks: openTasks.filter((t) => t.date === d || (i === 0 && coversDate(t, d))),
          always: i === 0,
          dropDate: d,
        });
      }
      return {
        hero: false,
        bold: "最近 7 天",
        light: "日程",
        hideToday: false,
        showList: true,
        sortable: true,
        kanban: false,
        list: null as TaskList | null,
        ctx: { date: td } as QuickContext,
        placeholder: "添加任务，如：周六 9点 去菜市场 #采购",
        groups: gs,
      };
    }

    if (v === "inbox") {
      const inb = openTasks.filter((t) => t.list === "inbox");
      return {
        hero: false,
        bold: "收集箱",
        light: "待整理",
        hideToday: false,
        showList: false,
        sortable: true,
        kanban: false,
        list: null as TaskList | null,
        ctx: { list: "inbox" } as QuickContext,
        placeholder: "先记下来，之后再拖进清单或时间线排期",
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
          doneGroup(doneTasks.filter((t) => t.list === "inbox"), "inbox"),
        ] as TaskGroup[],
      };
    }

    if (v.startsWith("list:")) {
      const l = listOf(v.slice(5));
      const lt = openTasks.filter((t) => t.list === l.id);
      const gs: TaskGroup[] = l.sections.map((sec) => ({
        key: `sec:${l.id}:${sec}`,
        title: sec,
        section: sec,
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
          tasks: rest,
          always: true,
          dropSection: "",
        });
      }
      gs.push(doneGroup(doneTasks.filter((t) => t.list === l.id), l.id));
      return {
        hero: false,
        bold: l.name,
        light: "",
        emoji: l.emoji,
        pastel: l.pastel,
        hideToday: false,
        showList: false,
        sortable: true,
        kanban: true,
        list: l,
        ctx: { list: l.id, section: l.sections[0] ?? null } as QuickContext,
        placeholder: `添加到「${l.name}」，支持「12月15日-18日」跨日语法`,
        groups: gs,
      };
    }

    if (v.startsWith("f:")) {
      const f = BUILTIN_FILTERS.find((x) => x.id === v.slice(2)) ?? BUILTIN_FILTERS[0];
      const matched = openTasks.filter(f.fn);
      const gs: TaskGroup[] = [INBOX_LIST, ...data.lists].map((l) => ({
        key: `f:${f.id}:${l.id}`,
        title: `${l.emoji} ${l.name}`,
        tasks: matched.filter((t) => t.list === l.id),
      }));
      return {
        hero: false,
        bold: f.name,
        light: "筛选",
        emoji: f.emoji,
        hideToday: false,
        showList: false,
        sortable: true,
        kanban: false,
        list: null as TaskList | null,
        ctx: f.ctx(),
        placeholder: "添加任务",
        groups: gs,
      };
    }

    if (v.startsWith("tag:")) {
      const tag = v.slice(4);
      return {
        hero: false,
        bold: `#${tag}`,
        light: "",
        hideToday: false,
        showList: true,
        sortable: true,
        kanban: false,
        list: null as TaskList | null,
        ctx: { tags: [tag] } as QuickContext,
        placeholder: `添加带 #${tag} 的任务`,
        groups: [
          {
            key: `tag:${tag}`,
            title: "未完成",
            tasks: openTasks.filter((t) => t.tags.includes(tag)),
            always: true,
          },
          doneGroup(doneTasks.filter((t) => t.tags.includes(tag)), `tag:${tag}`),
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
        hero: false,
        bold: "已完成",
        light: "记录",
        hideToday: false,
        showList: true,
        sortable: false,
        kanban: false,
        list: null as TaskList | null,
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
    const q = data.ui.search.trim().toLowerCase();
    const hit = (t: Task) =>
      t.title.toLowerCase().includes(q) ||
      t.notes.toLowerCase().includes(q) ||
      t.items.some((i) => i.text.toLowerCase().includes(q)) ||
      t.tags.some((g) => g.toLowerCase().includes(q));
    return {
      hero: false,
      bold: "搜索",
      light: `「${data.ui.search.trim()}」`,
      hideToday: false,
      showList: true,
      sortable: true,
      kanban: false,
      list: null as TaskList | null,
      ctx: null,
      placeholder: "",
      groups: [
        { key: "q:open", title: "未完成", tasks: openTasks.filter(hit) },
        { key: "q:done", title: "已完成", tasks: doneTasks.filter(hit), done: true },
      ] as TaskGroup[],
    };
  }, [data.ui.view, data.ui.search, data.lists, openTasks, doneTasks, td, listOf, moveLateToToday]);

  const mode = viewInfo.kanban ? data.ui.listMode[data.ui.view] || "list" : "list";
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

  // Today Hero Progress stats
  const todayStats = useMemo(() => {
    const todays = data.tasks.filter((t) => coversDate(t, td) || (t.done && t.doneAt === td));
    const doneN = todays.filter((t) => t.done).length;
    const total = todays.length;
    const left = total - doneN;
    const pct = total ? Math.round((doneN / total) * 100) : 0;
    return { doneN, total, left, pct };
  }, [data.tasks, td]);

  const now = new Date();
  const lu = lunar(now);

  const renderTaskRow = (t: Task) => {
    const selected = data.ui.sel === t.id;
    const w =
      viewInfo.hideToday && t.date === td && !t.endDate && !t.time
        ? { text: "", late: false }
        : whenLabel(t, td);
    const l = listOf(t.list);
    const span = spanDays(t);

    return (
      <li
        key={t.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("text/task-id", t.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        className={cn(
          "group flex items-center gap-3 min-h-[52px] px-3.5 py-2 rounded-[8px] bg-card shadow-[var(--shadow-card)] transition-shadow",
          selected && "ic-selected"
        )}
      >
        <TaskCheckbox
          checked={t.done}
          priority={t.pri}
          aria-label={`${t.done ? "标记为未完成" : "完成"}：${t.title}`}
          onCheckedChange={() => toggleTask(t.id)}
        />
        <button
          type="button"
          onClick={() => setUI({ sel: t.id })}
          className="min-w-0 flex-1 text-left cursor-pointer py-0.5"
        >
          <div
            className={cn(
              "text-[15px] leading-snug truncate",
              selected ? "font-semibold text-foreground" : "font-normal text-foreground",
              t.done && "text-muted-foreground"
            )}
          >
            {t.title || "未命名任务"}
          </div>
          {(t.items.length > 0 || t.notes || t.tags.length > 0 || viewInfo.showList) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-muted-foreground">
              {viewInfo.showList && (
                <span>
                  {l.emoji} {l.name}
                </span>
              )}
              {t.items.length > 0 && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <ListChecks className="h-3.5 w-3.5" />
                  {t.items.filter((i) => i.done).length}/{t.items.length}
                </span>
              )}
              {t.notes && (
                <span className="inline-flex items-center" title="有备注">
                  <FileText className="h-3.5 w-3.5" />
                </span>
              )}
              {t.tags.map((g) => (
                <span key={g} className="text-foreground/75">
                  #{g}
                </span>
              ))}
            </div>
          )}
        </button>
        {w.text && (
          <span
            className={cn(
              "shrink-0 rounded-[6px] px-2 py-0.5 text-[12px] font-medium tabular-nums",
              w.late
                ? "bg-[var(--pastel-blush)] text-destructive"
                : span > 1
                  ? "bg-[var(--pastel-mint)] text-foreground"
                  : "text-muted-foreground"
            )}
          >
            {w.text}
          </span>
        )}
      </li>
    );
  };

  return (
    <div className="h-full overflow-y-auto">
      <div
        className={cn(
          "mx-auto px-4 sm:px-7 py-5 sm:py-6 pb-32 md:pb-20",
          mode === "kanban" ? "max-w-none pb-4" : "max-w-[820px]"
        )}
      >
        {/* Header: Today Hero Card vs Standard Screen Header */}
        {viewInfo.hero ? (
          <Card className="p-5 sm:p-[22px] mb-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="md:hidden"
                    aria-label="打开清单导航"
                    onClick={() => setMobileDrawerOpen(true)}
                  >
                    <Menu className="h-5 w-5" />
                  </Button>
                  <ScreenTitle bold="今日" light="安排" />
                </div>
                <p className="text-[14px] text-muted-foreground">
                  {now.getMonth() + 1}月{now.getDate()}日 {WEEK_CN[now.getDay()]}
                  {lu ? ` · 农历${lu.month}${lu.day}` : ""} · 第 {isoWeek(now)} 周
                </p>
                {/* 4px Icemint Teal Progress Line (DESIGN.md §4) */}
                <div className="pt-1 max-w-[320px] space-y-1.5">
                  <div
                    role="progressbar"
                    aria-label="今天任务完成进度"
                    aria-valuenow={todayStats.pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1 w-full rounded-full bg-border overflow-hidden"
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{ width: `${todayStats.pct}%` }}
                    />
                  </div>
                  <div className="text-[13px] text-muted-foreground tabular-nums">
                    {todayStats.total === 0
                      ? "今天还没有安排"
                      : todayStats.left > 0
                        ? `已完成 ${todayStats.doneN} 件，还有 ${todayStats.left} 件进行中`
                        : `今天的 ${todayStats.total} 件都完成了`}
                  </div>
                </div>
              </div>
              <ContourDrawing
                variant="today"
                className="hidden sm:block h-[110px] w-[162px]"
              />
            </div>
          </Card>
        ) : (
          <header className="flex flex-wrap items-center gap-3 mb-5">
            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              aria-label="打开清单导航"
              onClick={() => setMobileDrawerOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <ScreenTitle
              bold={viewInfo.bold}
              light={viewInfo.light}
              icon={
                viewInfo.emoji ? (
                  <span
                    className={cn(
                      "grid place-items-center h-9 w-9 rounded-[5px] border-[1.2px] border-[var(--ic-ink)] text-[18px]",
                      viewInfo.pastel ? `pastel-${viewInfo.pastel}` : "bg-[var(--pastel-mint)]"
                    )}
                  >
                    {viewInfo.emoji}
                  </span>
                ) : undefined
              }
            />

            <div className="ml-auto flex flex-wrap items-center gap-2">
              {viewInfo.list && (
                <>
                  <SegmentedControl<"list" | "kanban">
                    ariaLabel="显示方式"
                    size="sm"
                    value={mode}
                    onChange={(val) =>
                      setUI((prev) => ({
                        listMode: { ...prev.listMode, [prev.view]: val },
                      }))
                    }
                    options={[
                      { value: "list", label: "列表", icon: <ListIcon className="h-3.5 w-3.5" /> },
                      { value: "kanban", label: "看板", icon: <Kanban className="h-3.5 w-3.5" /> },
                    ]}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    title="在日历时间线按该清单分组查看跨日排期"
                    onClick={() => openTimelineForList(viewInfo.list!.id)}
                  >
                    <GanttChart className="h-3.5 w-3.5 text-primary" />
                    <span>时间线查看</span>
                  </Button>
                </>
              )}

              {viewInfo.sortable && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="icon" className="h-8 w-8" aria-label="排序方式" title="排序方式">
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
                        className={cn(data.ui.sort === k && "font-semibold")}
                      >
                        {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </header>
        )}

        {/* Quick Add Bar (White Card Text Field, 1.5px Ink Focus) */}
        {viewInfo.ctx && (
          <div className="mb-5">
            <div className="flex items-center gap-2.5 h-12 px-4 rounded-[8px] bg-card shadow-[var(--shadow-card)] focus-within:shadow-[inset_0_0_0_1.5px_var(--ic-ink)] transition-shadow">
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
                className="flex-1 min-w-0 bg-transparent text-[15px] text-foreground placeholder:text-[var(--ic-tertiary)] focus:outline-none"
              />
              {quickInput.trim() ? (
                <Button size="sm" onClick={submitQuick}>
                  添加
                </Button>
              ) : (
                <kbd className="hidden sm:inline-flex h-5 items-center rounded-[4px] border border-border px-1.5 text-[11px] text-muted-foreground">
                  N
                </kbd>
              )}
            </div>
            {quickPreview && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
                {quickPreview.date && (
                  <Badge variant="mint">
                    <Calendar className="h-3 w-3" />
                    {dateText(quickPreview.date, quickPreview.endDate, quickPreview.time, 60)}
                  </Badge>
                )}
                {quickPreview.pri > 0 && (
                  <Badge variant="blush">
                    <Flag className="h-3 w-3" style={{ color: `var(--pri-${quickPreview.pri})` }} />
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
                <span className="text-[12px] text-muted-foreground ml-1">
                  {quickPreview.title ? "回车添加" : "还差任务名"}
                </span>
              </div>
            )}
          </div>
        )}

        {/* List Mode */}
        {mode === "list" && (
          <div className="space-y-6">
            {viewInfo.groups
              .filter((g) => g.tasks.length > 0 || g.always)
              .map((g) => {
                const collapsed =
                  data.ui.collapsed[g.key] ?? Boolean(g.defaultCollapsed);
                const sorted = g.done
                  ? [...g.tasks].sort(
                      (a, b) =>
                        (b.doneAt || "").localeCompare(a.doneAt || "") ||
                        b.order - a.order
                    )
                  : sortTasks(g.tasks, data.ui.sort);

                return (
                  <section
                    key={g.key}
                    onDragOver={(e) => {
                      if (g.dropDate || g.dropSection !== undefined) {
                        e.preventDefault();
                        setDragOverKey(g.key);
                      }
                    }}
                    onDragLeave={() => setDragOverKey(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverKey(null);
                      const taskId = e.dataTransfer.getData("text/task-id");
                      if (!taskId) return;
                      if (g.dropDate) {
                        updateTask(
                          taskId,
                          { date: g.dropDate, endDate: null },
                          `改到 ${dayWord(g.dropDate)}`,
                          true
                        );
                      } else if (g.dropSection !== undefined) {
                        const sec = g.dropSection || null;
                        updateTask(
                          taskId,
                          { section: sec },
                          `移到「${sec || "未分组"}」`,
                          true
                        );
                      }
                    }}
                    className={cn(
                      "rounded-[8px] transition-colors",
                      dragOverKey === g.key && "drop-highlight p-2 -m-2"
                    )}
                  >
                    <div className="flex items-center gap-2 mb-2.5 px-0.5">
                      <button
                        type="button"
                        aria-expanded={!collapsed}
                        onClick={() =>
                          setUI((prev) => ({
                            collapsed: { ...prev.collapsed, [g.key]: !collapsed },
                          }))
                        }
                        className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-foreground hover:opacity-80 cursor-pointer"
                      >
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 text-muted-foreground transition-transform",
                            collapsed && "-rotate-90"
                          )}
                        />
                        <span className={cn(g.late && "text-destructive")}>
                          {g.title}
                        </span>
                        {g.sub && (
                          <span className="text-[13px] font-normal text-muted-foreground">
                            {g.sub}
                          </span>
                        )}
                        <span className="text-[13px] font-normal text-muted-foreground tabular-nums">
                          {g.tasks.length}
                        </span>
                      </button>

                      {g.action && (
                        <button
                          type="button"
                          onClick={g.action.onClick}
                          className="ml-auto rounded-[6px] px-2.5 py-1 text-[13px] font-medium text-foreground hover:bg-card cursor-pointer"
                        >
                          {g.action.label}
                        </button>
                      )}
                    </div>

                    {!collapsed &&
                      (sorted.length > 0 ? (
                        <ul className="space-y-2.5">{sorted.map(renderTaskRow)}</ul>
                      ) : (
                        <Card className="p-4 text-[13.5px] text-muted-foreground">
                          {g.empty || "这个分组还是空的。"}
                        </Card>
                      ))}
                  </section>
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
      {mode === "kanban" && viewInfo.list && (
        <div
          role="region"
          aria-label="看板列"
          tabIndex={0}
          className="flex items-start gap-4 overflow-x-auto px-4 sm:px-7 pb-20"
        >
          {viewInfo.groups
            .filter((g) => !g.done)
            .map((g, idx) => {
              const pastels = ["lavender", "cream", "ice", "blush", "mint"] as const;
              const colKey = g.section ?? "__none__";
              return (
                <section
                  key={g.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverKey(g.key);
                  }}
                  onDragLeave={() => setDragOverKey(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverKey(null);
                    const taskId = e.dataTransfer.getData("text/task-id");
                    if (!taskId) return;
                    const sec = g.section ?? null;
                    updateTask(
                      taskId,
                      { section: sec },
                      `移到「${sec || "未分组"}」`,
                      true
                    );
                  }}
                  className={cn(
                    "w-[280px] shrink-0 rounded-[8px] p-3 space-y-2.5 transition-shadow",
                    `pastel-${pastels[idx % pastels.length]}`,
                    dragOverKey === g.key && "ic-selected"
                  )}
                >
                  <header className="flex items-center justify-between px-1">
                    <h2 className="text-[14px] font-semibold text-foreground">
                      {g.title}
                    </h2>
                    <span className="text-[12px] text-muted-foreground tabular-nums">
                      {g.tasks.length}
                    </span>
                  </header>

                  <ul className="space-y-2 min-h-[12px]">
                    {sortTasks(g.tasks, data.ui.sort).map((t) => {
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
                            "rounded-[8px] bg-card p-3 shadow-[var(--shadow-card)] flex items-start gap-2.5 cursor-grab active:cursor-grabbing",
                            selected && "ic-selected"
                          )}
                        >
                          <TaskCheckbox
                            size="sm"
                            checked={t.done}
                            priority={t.pri}
                            className="mt-0.5"
                            onCheckedChange={() => toggleTask(t.id)}
                          />
                          <button
                            type="button"
                            onClick={() => setUI({ sel: t.id })}
                            className="min-w-0 flex-1 text-left cursor-pointer space-y-1"
                          >
                            <div className="text-[14px] font-medium text-foreground leading-snug">
                              {t.title}
                            </div>
                            {w.text && (
                              <div
                                className={cn(
                                  "text-[12px] tabular-nums",
                                  w.late ? "text-destructive" : "text-muted-foreground"
                                )}
                              >
                                {w.text}
                              </div>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  <input
                    value={colDrafts[colKey] || ""}
                    onChange={(e) =>
                      setColDrafts((prev) => ({ ...prev, [colKey]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        const raw = (colDrafts[colKey] || "").trim();
                        if (!raw) return;
                        addTaskFromQuick(raw, {
                          list: viewInfo.list!.id,
                          section: g.section ?? null,
                        });
                        setColDrafts((prev) => ({ ...prev, [colKey]: "" }));
                      }
                    }}
                    placeholder="+ 添加任务"
                    aria-label={`添加任务到${g.title}`}
                    className="w-full h-9 rounded-[6px] bg-card/75 px-2.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:bg-card focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
                  />
                </section>
              );
            })}

          {/* Add New Section Column */}
          <div className="w-[240px] shrink-0 rounded-[8px] border border-dashed border-border p-3">
            <input
              value={newSecName}
              onChange={(e) => setNewSecName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing && newSecName.trim()) {
                  addSection(viewInfo.list!.id, newSecName);
                  setNewSecName("");
                }
              }}
              placeholder="+ 新分组（回车创建）"
              aria-label="新建分组"
              className="w-full h-9 rounded-[6px] bg-card px-2.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
