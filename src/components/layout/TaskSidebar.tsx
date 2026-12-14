import React, { useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, Inbox, Plus, Search, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { BUILTIN_FILTERS, countOpenToday, useAppStore } from "@/store/useAppStore";
import { addDays, coversDate, effectiveEndDate, iso, todayISO } from "@/lib/dates";
import { Button } from "@/components/ui/button";

interface TaskSidebarProps {
  inDrawer?: boolean;
}

export function TaskSidebar({ inDrawer = false }: TaskSidebarProps) {
  const {
    data,
    allTags,
    setUI,
    setDialog,
    setMobileDrawerOpen,
    updateTask,
    listOf,
  } = useAppStore();
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const td = todayISO();
  const wkEnd = iso(addDays(new Date(), 6));
  const openTasks = useMemo(() => data.tasks.filter((t) => !t.done), [data.tasks]);

  const counts = useMemo(() => {
    const lists: Record<string, number> = {};
    for (const l of data.lists) {
      lists[l.id] = openTasks.filter((t) => t.list === l.id).length;
    }
    const filters: Record<string, number> = {};
    for (const f of BUILTIN_FILTERS) {
      filters[f.id] = openTasks.filter(f.fn).length;
    }
    return {
      today: countOpenToday(data.tasks),
      next7: openTasks.filter((t) => {
        const end = effectiveEndDate(t);
        return Boolean(t.date && end && t.date <= wkEnd);
      }).length,
      inbox: openTasks.filter((t) => t.list === "inbox").length,
      lists,
      filters,
    };
  }, [data.tasks, data.lists, openTasks, wkEnd]);

  const curView = data.ui.view;

  const selectView = (view: string) => {
    setUI((prev) => ({
      module: "tasks",
      view,
      sel: null,
      search: view === "search" ? prev.search : "",
    }));
    if (inDrawer) setMobileDrawerOpen(false);
  };

  const handleSearch = (v: string) => {
    setUI((prev) => {
      if (v.trim()) {
        return {
          module: "tasks",
          search: v,
          prevView: prev.view !== "search" ? prev.view : prev.prevView,
          view: "search",
        };
      }
      return {
        search: "",
        view: prev.view === "search" ? prev.prevView || "today" : prev.view,
      };
    });
  };

  const onDropOnList = (e: React.DragEvent, listId: string) => {
    e.preventDefault();
    setDragOverKey(null);
    const taskId = e.dataTransfer.getData("text/task-id");
    if (!taskId) return;
    const targetList = listOf(listId);
    updateTask(
      taskId,
      { list: listId, section: targetList.sections[0] ?? null },
      `移到了「${targetList.name}」`,
      true
    );
  };

  const onDropOnToday = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverKey(null);
    const taskId = e.dataTransfer.getData("text/task-id");
    if (!taskId) return;
    const task = data.tasks.find((t) => t.id === taskId);
    if (!task || (task.date === td && !task.endDate)) return;
    updateTask(taskId, { date: td, endDate: null }, "改到今天", true);
  };

  const navRowClass = (active: boolean, key: string) =>
    cn(
      "w-full flex items-center gap-2.5 min-h-[38px] px-2.5 py-1.5 rounded-[6px] text-[13.5px] transition-all cursor-pointer text-left",
      active
        ? "bg-card text-foreground font-semibold shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
        : "text-foreground/85 font-normal hover:bg-card/80 hover:text-foreground",
      dragOverKey === key && "drop-highlight"
    );

  return (
    <div className="flex h-full flex-col overflow-y-auto px-3 py-3.5 bg-background">
      {/* Search field (DESIGN.md Text/Search Field: white card, 8px radius, focus 1.5px ink) */}
      <label className="relative flex items-center gap-2 h-10 px-3 mb-3 rounded-[8px] bg-card shadow-[var(--shadow-card)] focus-within:shadow-[inset_0_0_0_1.5px_var(--ic-ink)] transition-shadow">
        <Search className="h-4 w-4 text-muted-foreground shrink-0" strokeWidth={1.6} />
        <input
          id="rike-search"
          type="search"
          value={data.ui.search}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="搜索任务"
          aria-label="搜索任务"
          className="w-full min-w-0 bg-transparent text-[13.5px] text-foreground placeholder:text-[var(--ic-tertiary)] focus:outline-none"
        />
        <kbd className="hidden sm:inline-flex h-5 items-center rounded-[4px] border border-border px-1.5 text-[11px] text-muted-foreground">
          /
        </kbd>
      </label>

      {/* Smart Lists */}
      <ul className="space-y-1">
        <li>
          <button
            type="button"
            aria-current={curView === "today" ? "page" : undefined}
            onClick={() => selectView("today")}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverKey("today");
            }}
            onDragLeave={() => setDragOverKey(null)}
            onDrop={onDropOnToday}
            className={navRowClass(curView === "today", "today")}
          >
            <span className="grid place-items-center h-6 w-6 rounded-[5px] bg-[var(--pastel-mint)] border border-[var(--ic-ink)] text-[11px] font-bold text-foreground tabular-nums shrink-0">
              {new Date().getDate()}
            </span>
            <span className="flex-1 truncate">今天</span>
            {counts.today > 0 && (
              <span className="text-[12px] text-muted-foreground tabular-nums">
                {counts.today}
              </span>
            )}
          </button>
        </li>
        <li>
          <button
            type="button"
            aria-current={curView === "next7" ? "page" : undefined}
            onClick={() => selectView("next7")}
            className={navRowClass(curView === "next7", "next7")}
          >
            <span className="grid place-items-center h-6 w-6 rounded-[5px] bg-[var(--pastel-ice)] border border-[var(--ic-ink)] shrink-0">
              <CalendarDays className="h-3.5 w-3.5 text-foreground" strokeWidth={1.7} />
            </span>
            <span className="flex-1 truncate">最近 7 天</span>
            {counts.next7 > 0 && (
              <span className="text-[12px] text-muted-foreground tabular-nums">
                {counts.next7}
              </span>
            )}
          </button>
        </li>
        <li>
          <button
            type="button"
            aria-current={curView === "inbox" ? "page" : undefined}
            onClick={() => selectView("inbox")}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverKey("inbox");
            }}
            onDragLeave={() => setDragOverKey(null)}
            onDrop={(e) => onDropOnList(e, "inbox")}
            className={navRowClass(curView === "inbox", "inbox")}
          >
            <span className="grid place-items-center h-6 w-6 rounded-[5px] bg-[var(--pastel-lavender)] border border-[var(--ic-ink)] shrink-0">
              <Inbox className="h-3.5 w-3.5 text-foreground" strokeWidth={1.7} />
            </span>
            <span className="flex-1 truncate">收集箱</span>
            {counts.inbox > 0 && (
              <span className="text-[12px] text-muted-foreground tabular-nums">
                {counts.inbox}
              </span>
            )}
          </button>
        </li>
      </ul>

      {/* Custom Lists */}
      <div className="flex items-center justify-between pt-5 pb-1.5 px-2">
        <h2 className="text-[12.5px] font-semibold text-muted-foreground">清单</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="新建清单"
          title="新建清单"
          onClick={() => setDialog("list")}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      <ul className="space-y-1">
        {data.lists.map((l) => {
          const active = curView === `list:${l.id}`;
          return (
            <li key={l.id}>
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => selectView(`list:${l.id}`)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverKey(`list:${l.id}`);
                }}
                onDragLeave={() => setDragOverKey(null)}
                onDrop={(e) => onDropOnList(e, l.id)}
                className={navRowClass(active, `list:${l.id}`)}
              >
                <span
                  className={cn(
                    "grid place-items-center h-6 w-6 rounded-[5px] border border-[var(--ic-ink)] text-[13px] shrink-0",
                    `pastel-${l.pastel}`
                  )}
                >
                  {l.emoji}
                </span>
                <span className="flex-1 truncate">{l.name}</span>
                {(counts.lists[l.id] ?? 0) > 0 && (
                  <span className="text-[12px] text-muted-foreground tabular-nums">
                    {counts.lists[l.id]}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {/* Filters */}
      <div className="pt-5 pb-1.5 px-2">
        <h2 className="text-[12.5px] font-semibold text-muted-foreground">过滤器</h2>
      </div>
      <ul className="space-y-1">
        {BUILTIN_FILTERS.map((f) => {
          const active = curView === `f:${f.id}`;
          return (
            <li key={f.id}>
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => selectView(`f:${f.id}`)}
                className={navRowClass(active, `f:${f.id}`)}
              >
                <span className="grid place-items-center w-6 text-[14px] shrink-0">
                  {f.emoji}
                </span>
                <span className="flex-1 truncate">{f.name}</span>
                {(counts.filters[f.id] ?? 0) > 0 && (
                  <span className="text-[12px] text-muted-foreground tabular-nums">
                    {counts.filters[f.id]}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {/* Tags (DESIGN.md: 6px chips, never pills) */}
      {allTags.length > 0 && (
        <>
          <div className="pt-5 pb-1.5 px-2">
            <h2 className="text-[12.5px] font-semibold text-muted-foreground">标签</h2>
          </div>
          <div className="flex flex-wrap gap-1.5 px-1.5">
            {allTags.map((tag) => {
              const active = curView === `tag:${tag}`;
              return (
                <button
                  key={tag}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => selectView(`tag:${tag}`)}
                  className={cn(
                    "inline-flex items-center rounded-[6px] px-2.5 py-1 text-[12px] transition-shadow cursor-pointer",
                    active
                      ? "bg-card text-foreground font-semibold shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
                      : "bg-card text-muted-foreground font-medium shadow-[var(--shadow-card)] hover:text-foreground"
                  )}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Footer: Completed (+ Settings in mobile drawer) */}
      <div className="mt-auto pt-4 mt-5 border-t border-border space-y-1">
        <button
          type="button"
          aria-current={curView === "done" ? "page" : undefined}
          onClick={() => selectView("done")}
          className={navRowClass(curView === "done", "done")}
        >
          <CheckCircle2 className="h-[18px] w-[18px] text-primary shrink-0" strokeWidth={1.8} />
          <span className="flex-1 truncate">已完成</span>
        </button>
        {inDrawer && (
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              setDialog("settings");
            }}
            className={navRowClass(false, "settings")}
          >
            <SlidersHorizontal className="h-[18px] w-[18px] text-muted-foreground shrink-0" strokeWidth={1.8} />
            <span className="flex-1 truncate">设置</span>
          </button>
        )}
      </div>
    </div>
  );
}
