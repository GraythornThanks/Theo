import React, { useEffect } from "react";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Plus, RefreshCw, WifiOff } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { cn } from "@/lib/utils";
import { shiftCalendarDate, usePlannerStore } from "@/stores/plannerStore";
import { todayISO } from "@/lib/dates";
import type { ModuleKey } from "@/types/domain";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { PlannerDndProvider } from "@/components/planner/PlannerDndContext";
import { TaskSidebar } from "@/components/planner/TaskSidebar";
import { CalendarSidebar } from "@/components/planner/CalendarSidebar";
import { useCalendarViews } from "@/components/planner/useCalendarViews";
import { DetailPanel } from "@/components/shell/DetailPanel";
import { PlannerDialogs } from "@/components/shell/PlannerDialogs";
import { isKitchenSubFlowRoute, TheoRail } from "./TheoRail";
import { GlobalTimerBar } from "./GlobalTimerBar";

function OfflineBar() {
  const offline = useAuthStore(s => s.offlineSession || s.syncStatus === "offline");
  const pending = useAuthStore(s => s.pendingMutations);
  const refresh = useAuthStore(s => s.refreshSnapshot);
  if (!offline) return null;
  return (
    <div className="flex shrink-0 items-center gap-2 bg-[var(--pastel-mint)] pl-4 pr-2 text-xs text-foreground">
      <WifiOff size={15} aria-hidden="true" />
      <span role="status" className="flex-1">离线模式 · {pending ? `${pending} 项待同步` : "正在使用本机数据"}</span>
      <button type="button" className="inline-flex h-9 items-center gap-1 px-2 font-semibold"
        onClick={() => void refresh("已恢复同步")}>
        <RefreshCw size={13} />重试
      </button>
    </div>
  );
}

// Keep focus inside a newly opened sheet without activating the first control
// or raising the mobile keyboard. Tab still reaches the first control.
function focusSheet(event: Event) {
  if (event.target instanceof HTMLElement) {
    event.preventDefault();
    event.target.focus({ preventScroll: true });
  }
}

function pathToPlannerModule(pathname: string): ModuleKey | null {
  if (pathname === "/tasks" || pathname.startsWith("/tasks/")) return "tasks";
  if (pathname === "/calendar" || pathname.startsWith("/calendar/"))
    return "calendar";
  if (pathname === "/matrix" || pathname.startsWith("/matrix/")) return "matrix";
  if (pathname === "/habits" || pathname.startsWith("/habits/")) return "habits";
  return null;
}

export function TheoShell() {
  const location = useLocation();
  const navigate = useNavigate();

  const ui = usePlannerStore((s) => s.ui);
  const srMessage = usePlannerStore((s) => s.srMessage);
  const mobileDrawerOpen = usePlannerStore((s) => s.mobileDrawerOpen);
  const setMobileDrawerOpen = usePlannerStore((s) => s.setMobileDrawerOpen);
  const dialog = usePlannerStore((s) => s.dialog);
  const setUI = usePlannerStore((s) => s.setUI);
  const taskOf = usePlannerStore((s) => s.taskOf);
  const habitOf = usePlannerStore((s) => s.habitOf);
  const startTask = usePlannerStore((s) => s.startTask);

  const isOverlayDetail = useMediaQuery("(max-width: 1180px)");
  const calendarViews = useCalendarViews();
  const plannerMod = pathToPlannerModule(location.pathname);

  useEffect(() => {
    if (plannerMod && ui.module !== plannerMod) {
      setUI({ module: plannerMod });
    }
  }, [plannerMod, ui.module, setUI]);

  const detailOpen =
    plannerMod === "habits"
      ? Boolean(habitOf(ui.habitSel))
      : plannerMod !== null
        ? Boolean(taskOf(ui.sel))
        : false;

  const showSidebar = plannerMod === "tasks" || plannerMod === "calendar";

  // Global keyboard shortcuts (1-9 cross-domain + Planner shortcuts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (dialog || (e.target instanceof Element && e.target.closest('[role="dialog"]'))) return;
      if (e.key === "Escape") {
        if (detailOpen) {
          e.preventDefault();
          setUI({ sel: null, habitSel: null });
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;

      const k = e.key;
      const routeShortcuts: Record<string, string> = {
        "1": "/tasks",
        "2": "/calendar",
        "3": "/matrix",
        "4": "/habits",
        "5": "/recipes",
        "6": "/events",
        "7": "/kitchen",
        "8": "/settings",
        "9": "/notes",
      };
      if (routeShortcuts[k]) {
        e.preventDefault();
        setMobileDrawerOpen(false);
        navigate(routeShortcuts[k]);
        return;
      }

      if (k === "n" || k === "N") {
        e.preventDefault();
        const addEvent = document.getElementById("add-event");
        if (addEvent) {
          addEvent.click();
          return;
        }
        const q =
          document.getElementById("quick-note") ||
          document.getElementById("rike-quick") ||
          document.getElementById("q-add-3");
        if (q) {
          q.focus();
        } else {
          navigate("/tasks");
          window.setTimeout(
            () => document.getElementById("rike-quick")?.focus(),
            40
          );
        }
        return;
      }

      if (k === "/") {
        e.preventDefault();
        const noteSearch = document.getElementById("note-search");
        if (noteSearch) return noteSearch.focus();
        if (plannerMod !== "tasks") navigate("/tasks");
        window.setTimeout(
          () => document.getElementById("rike-search")?.focus(),
          40
        );
        return;
      }

      if (plannerMod === "calendar") {
        if (k === "t" || k === "T") {
          e.preventDefault();
          setUI({ calDate: todayISO() });
        } else if (k === "ArrowLeft" || k === "ArrowRight") {
          e.preventDefault();
          const dir = k === "ArrowLeft" ? -1 : 1;
          setUI({ calDate: shiftCalendarDate(ui.calDate, ui.calView, dir) });
        } else {
          const nextView = calendarViews.find((v) => v.shortcut === k.toLowerCase())?.value;
          if (nextView) {
            setUI({ calView: nextView });
            navigate(`/calendar?view=${nextView}`, { replace: true });
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    plannerMod,
    calendarViews,
    ui.calView,
    ui.calDate,
    detailOpen,
    dialog,
    navigate,
    setMobileDrawerOpen,
    setUI,
  ]);

  const handleMobileFab = () => {
    const q = document.getElementById("rike-quick");
    if (q) {
      q.scrollIntoView({ block: "center" });
      q.focus();
    } else {
      startTask({ date: todayISO() });
    }
  };

  return (
    <PlannerDndProvider>
      <div className="h-[100dvh] w-full bg-background text-foreground flex flex-col md:flex-row overflow-hidden">
        {/* Unified Dual-Domain Navigation Rail (Desktop) / Dual-Face Bar (Mobile) */}
        <TheoRail
          onNavigate={() => {
            setMobileDrawerOpen(false);
            setUI({ sel: null, habitSel: null });
          }}
        />

        {/* Context Sidebar (Desktop only, Tasks / Calendar) */}
        {showSidebar && (
          <aside
            aria-label={plannerMod === "calendar" ? "日历侧边栏" : "清单侧边栏"}
            className={cn(
              "hidden shrink-0 h-full border-r border-border",
              plannerMod === "calendar" ? "lg:block w-[268px]" : "md:block w-[252px]"
            )}
          >
            {plannerMod === "calendar" ? <CalendarSidebar /> : <TaskSidebar />}
          </aside>
        )}

        {/* Primary Content Area */}
        <main
          className={cn(
            "flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden md:pb-0",
            isKitchenSubFlowRoute(location.pathname)
              ? "pb-0"
              : "pb-[calc(64px+env(safe-area-inset-bottom,0px))]",
          )}
        >
          <OfflineBar />
          <div className="min-h-0 flex-1 overflow-hidden"><Outlet /></div>
        </main>

        {/* Desktop Inline Detail Column (>1180px) */}
        {!isOverlayDetail && detailOpen && (
          <aside
            aria-label="详情面板"
            className="w-[384px] shrink-0 h-full border-l border-border bg-card overflow-hidden"
          >
            <DetailPanel />
          </aside>
        )}

        {/* Tablet / Mobile Detail Sheet (<=1180px) */}
        {isOverlayDetail && (
          <Sheet
            open={detailOpen}
            onOpenChange={(open) => {
              if (!open) setUI({ sel: null, habitSel: null });
            }}
          >
            <SheetContent
              side="right"
              className="p-0 overflow-hidden"
              onOpenAutoFocus={plannerMod !== "habits" && taskOf(ui.sel)?.title ? focusSheet : undefined}
            >
              <SheetTitle className="sr-only">详情</SheetTitle>
              <SheetDescription className="sr-only">
                查看或编辑当前选中项的详细信息
              </SheetDescription>
              <DetailPanel />
            </SheetContent>
          </Sheet>
        )}

        {/* Mobile Sidebar Navigation Sheet */}
        <Sheet open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
          <SheetContent side="left" className="p-0 overflow-hidden" onOpenAutoFocus={focusSheet}>
            <SheetTitle className="sr-only">
              {plannerMod === "calendar" ? "日历菜单" : "导航抽屉"}
            </SheetTitle>
            <SheetDescription className="sr-only">
              {plannerMod === "calendar"
                ? "切换日历视图、选择日期或查看待安排任务"
                : "切换清单或过滤器"}
            </SheetDescription>
            {plannerMod === "calendar" ? (
              <CalendarSidebar inDrawer />
            ) : (
              <TaskSidebar inDrawer />
            )}
          </SheetContent>
        </Sheet>

        {/* Mobile Floating Action Button (Tasks) */}
        {plannerMod === "tasks" && ui.view !== "events" && (
          <button
            type="button"
            aria-label="新建任务"
            onClick={handleMobileFab}
            className="task-fab md:hidden fixed right-5 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-20 grid place-items-center h-14 w-14 rounded-[8px] bg-primary text-primary-foreground shadow-[var(--shadow-float)] active:opacity-85 cursor-pointer"
          >
            <Plus className="h-6 w-6" strokeWidth={2.4} />
          </button>
        )}

        <GlobalTimerBar />
        <PlannerDialogs />

        {/* Screen-reader live region */}
        <div className="sr-only" aria-live="polite">
          {srMessage}
        </div>
      </div>
    </PlannerDndProvider>
  );
}
