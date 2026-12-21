import React, { useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useDroppable } from "@dnd-kit/core";
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Inbox,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  BUILTIN_FILTERS,
  computeAllTags,
  countOpenToday,
  usePlannerStore,
} from "@/stores/plannerStore";
import type { PlannerDropTargetData } from "@/components/planner/PlannerDndContext";
import { addDays, effectiveEndDate, iso, todayISO } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { isOpenTodo } from "@/types/planner";

interface TaskSidebarProps {
  inDrawer?: boolean;
}

function DroppableNavButton({
  dropId,
  dropData,
  active,
  onClick,
  children,
}: {
  dropId: string;
  dropData: PlannerDropTargetData;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: dropId,
    data: dropData,
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "touch-target w-full flex items-center gap-2.5 min-h-[38px] px-2.5 py-1.5 rounded-[6px] text-[13.5px] transition-all cursor-pointer text-left",
        active
          ? "bg-card text-foreground font-semibold shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
          : "text-foreground/85 font-normal hover:bg-card/80 hover:text-foreground",
        isOver && "drop-highlight"
      )}
    >
      {children}
    </button>
  );
}

export function TaskSidebar({ inDrawer = false }: TaskSidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const tasks = usePlannerStore((s) => s.tasks);
  const lists = usePlannerStore((s) => s.lists);
  const ui = usePlannerStore((s) => s.ui);
  const setUI = usePlannerStore((s) => s.setUI);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const setMobileDrawerOpen = usePlannerStore((s) => s.setMobileDrawerOpen);

  const wkEnd = iso(addDays(new Date(), 6));
  const openTasks = useMemo(() => tasks.filter(isOpenTodo), [tasks]);
  const allTags = useMemo(() => computeAllTags(tasks), [tasks]);

  const counts = useMemo(() => {
    const today = todayISO();
    const listCounts: Record<string, number> = {};
    for (const l of lists) {
      listCounts[l.id] = openTasks.filter((t) => t.list === l.id).length;
    }
    const filterCounts: Record<string, number> = {};
    for (const f of BUILTIN_FILTERS) {
      filterCounts[f.id] = openTasks.filter(f.fn).length;
    }
    return {
      today: countOpenToday(tasks),
      next7: openTasks.filter((t) => {
        const end = effectiveEndDate(t);
        return Boolean(t.date && end && t.date <= wkEnd && (end >= today || !t.carryoverIgnored));
      }).length,
      inbox: openTasks.filter((t) => t.list === "inbox").length,
      lists: listCounts,
      filters: filterCounts,
    };
  }, [tasks, lists, openTasks, wkEnd]);

  const curView = ui.view;

  const selectView = (view: string) => {
    setUI((prev) => ({
      module: "tasks",
      view,
      sel: null,
      search: view === "search" ? prev.search : "",
    }));
    // Bare /tasks restores the last view. An explicit selection must win over
    // the previous route even if React commits the navigation asynchronously.
    const targetUrl = `/tasks?view=${encodeURIComponent(view)}`;
    navigate(targetUrl, { replace: location.pathname === "/tasks" });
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
    if (location.pathname !== "/tasks") {
      navigate("/tasks");
    }
  };

  const navRowClass = (active: boolean) =>
    cn(
      "touch-target w-full flex items-center gap-2.5 min-h-[38px] px-2.5 py-1.5 rounded-[6px] text-[13.5px] transition-all cursor-pointer text-left",
      active
        ? "bg-card text-foreground font-semibold shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
        : "text-foreground/85 font-normal hover:bg-card/80 hover:text-foreground"
    );

  const navigation = (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-1 pb-3.5">
      {/* Smart Lists */}
      <ul className="space-y-1">
        <li>
          <DroppableNavButton
            dropId="sidebar-drop:today"
            dropData={{ kind: "sidebar-today" }}
            active={curView === "today"}
            onClick={() => selectView("today")}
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
          </DroppableNavButton>
        </li>
        <li>
          <button
            type="button"
            aria-current={curView === "next7" ? "page" : undefined}
            onClick={() => selectView("next7")}
            className={navRowClass(curView === "next7")}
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
          <button type="button" aria-current={curView === "events" ? "page" : undefined}
            onClick={() => selectView("events")} className={navRowClass(curView === "events")}>
            <span className="grid place-items-center size-6 rounded-[5px] bg-[var(--pastel-cream)] border border-[var(--ic-ink)] shrink-0">
              <Bell className="size-3.5" strokeWidth={1.7} />
            </span>
            事件
          </button>
        </li>
        <li>
          <DroppableNavButton
            dropId="sidebar-drop:inbox"
            dropData={{ kind: "sidebar-list", listId: "inbox" }}
            active={curView === "inbox"}
            onClick={() => selectView("inbox")}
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
          </DroppableNavButton>
        </li>
      </ul>

      {/* Custom Lists */}
      <div className="flex items-center justify-between pt-5 pb-1.5 px-2">
        <h2 className="text-[12.5px] font-semibold text-muted-foreground">清单</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          className="touch-target"
          aria-label="新建清单"
          title="新建清单"
          onClick={() => setDialog("list")}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      <ul className="space-y-1">
        {lists.map((l) => {
          const active = curView === `list:${l.id}`;
          return (
            <li key={l.id}>
              <DroppableNavButton
                dropId={`sidebar-drop:list:${l.id}`}
                dropData={{ kind: "sidebar-list", listId: l.id }}
                active={active}
                onClick={() => selectView(`list:${l.id}`)}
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
              </DroppableNavButton>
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
                className={navRowClass(active)}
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

      {/* Tags */}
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
                    "touch-target inline-flex items-center rounded-[6px] px-2.5 py-1 text-[12px] transition-shadow cursor-pointer",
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
          className={navRowClass(curView === "done")}
        >
          <CheckCircle2 className="h-[18px] w-[18px] text-primary shrink-0" strokeWidth={1.8} />
          <span className="flex-1 truncate">已完成</span>
        </button>
        {inDrawer && (
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              navigate("/settings");
            }}
            className={navRowClass(false)}
          >
            <SlidersHorizontal
              className="h-[18px] w-[18px] text-muted-foreground shrink-0"
              strokeWidth={1.8}
            />
            <span className="flex-1 truncate">设置</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-full flex-col bg-background">
      <label className="mx-3 mt-3.5 mb-2 flex h-12 shrink-0 items-center md:h-10 gap-2 px-3 rounded-[8px] bg-card shadow-[var(--shadow-card)] focus-within:shadow-[inset_0_0_0_1.5px_var(--ic-ink)] transition-shadow">
        <Search className="h-4 w-4 text-muted-foreground shrink-0" strokeWidth={1.6} />
        <input
          id="rike-search"
          type="search"
          value={ui.search}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="搜索任务"
          aria-label="搜索任务"
          className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-foreground placeholder:text-[var(--ic-tertiary)] focus:outline-none!"
        />
        <kbd className="hidden sm:inline-flex h-5 items-center rounded-[4px] border border-border px-1.5 text-[11px] text-muted-foreground">
          /
        </kbd>
      </label>
      {navigation}
    </div>
  );
}
