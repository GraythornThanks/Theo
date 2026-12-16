import React, { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePlannerStore } from "@/stores/plannerStore";
import { addDays, iso, parseISO, todayISO } from "@/lib/dates";
import type { CalendarView as CalendarViewMode, ModuleKey } from "@/types/domain";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { PlannerDndProvider } from "@/components/planner/PlannerDndContext";
import { TaskSidebar } from "@/components/planner/TaskSidebar";
import { CalendarSidebar } from "@/components/planner/CalendarSidebar";
import { DetailPanel } from "@/components/shell/DetailPanel";
import { PlannerDialogs } from "@/components/shell/PlannerDialogs";
import { isKitchenSubFlowRoute, TheoRail } from "./TheoRail";
import { GlobalTimerBar } from "./GlobalTimerBar";

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia(query);
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [query]);
  return matches;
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
  const createTask = usePlannerStore((s) => s.createTask);

  const isOverlayDetail = useMediaQuery("(max-width: 1180px)");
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

  // Global keyboard shortcuts (1-8 cross-domain + Planner shortcuts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (dialog) return;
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
      };
      if (routeShortcuts[k]) {
        e.preventDefault();
        setMobileDrawerOpen(false);
        navigate(routeShortcuts[k]);
        return;
      }

      if (k === "n" || k === "N") {
        e.preventDefault();
        const q =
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
        if (plannerMod !== "tasks") navigate("/tasks");
        window.setTimeout(
          () => document.getElementById("rike-search")?.focus(),
          40
        );
        return;
      }

      if (plannerMod === "calendar") {
        const anchor = parseISO(ui.calDate);
        if (k === "t" || k === "T") {
          e.preventDefault();
          setUI({ calDate: todayISO() });
        } else if (k === "ArrowLeft" || k === "ArrowRight") {
          e.preventDefault();
          const dir = k === "ArrowLeft" ? -1 : 1;
          const v = ui.calView;
          const next =
            v === "month"
              ? iso(new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1))
              : v === "week"
                ? iso(addDays(anchor, dir * 7))
                : v === "days3"
                  ? iso(addDays(anchor, dir * 3))
                  : v === "timeline"
                    ? iso(addDays(anchor, dir * ui.tlSpan))
                    : iso(addDays(anchor, dir * 14));
          setUI({ calDate: next });
        } else {
          const calMap: Record<string, CalendarViewMode> = {
            m: "month",
            w: "week",
            d: "days3",
            l: "timeline",
            a: "agenda",
          };
          const lower = k.toLowerCase();
          if (calMap[lower]) {
            const nextView = calMap[lower];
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
    ui.calView,
    ui.calDate,
    ui.tlSpan,
    detailOpen,
    dialog,
    navigate,
    setMobileDrawerOpen,
    setUI,
  ]);

  const handleMobileFab = () => {
    if (plannerMod === "calendar") {
      const created = createTask({
        title: "",
        date: ui.calDate,
        endDate:
          ui.calView === "timeline"
            ? iso(addDays(parseISO(ui.calDate), 1))
            : null,
      });
      setUI({ sel: created.id });
      return;
    }
    const q = document.getElementById("rike-quick");
    if (q) {
      q.scrollIntoView({ block: "center" });
      q.focus();
    } else {
      const created = createTask({ title: "", date: todayISO() });
      setUI({ sel: created.id });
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
              "hidden md:block shrink-0 h-full border-r border-border",
              plannerMod === "calendar" ? "w-[268px]" : "w-[252px]"
            )}
          >
            {plannerMod === "calendar" ? <CalendarSidebar /> : <TaskSidebar />}
          </aside>
        )}

        {/* Primary Content Area */}
        <main
          className={cn(
            "flex-1 min-w-0 min-h-0 overflow-hidden md:pb-0",
            isKitchenSubFlowRoute(location.pathname)
              ? "pb-0"
              : "pb-[calc(64px+env(safe-area-inset-bottom,0px))]",
          )}
        >
          <Outlet />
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
            <SheetContent side="right" className="p-0 overflow-hidden">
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
          <SheetContent side="left" className="p-0 overflow-hidden">
            <SheetTitle className="sr-only">导航抽屉</SheetTitle>
            <SheetDescription className="sr-only">
              切换清单、过滤器或查看迷你日历
            </SheetDescription>
            {plannerMod === "calendar" ? (
              <CalendarSidebar />
            ) : (
              <TaskSidebar inDrawer />
            )}
          </SheetContent>
        </Sheet>

        {/* Mobile Floating Action Button (Tasks & Calendar) */}
        {(plannerMod === "tasks" || plannerMod === "calendar") && (
          <button
            type="button"
            aria-label="新建任务"
            onClick={handleMobileFab}
            className="md:hidden fixed right-5 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-20 grid place-items-center h-14 w-14 rounded-[8px] bg-primary text-primary-foreground shadow-[var(--shadow-float)] active:opacity-85 cursor-pointer"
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
