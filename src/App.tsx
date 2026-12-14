import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppStoreProvider, useAppStore } from "@/store/useAppStore";
import { addDays, iso, parseISO, todayISO } from "@/lib/dates";
import type { CalendarView as CalendarViewMode, ModuleKey } from "@/types/domain";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { AppRail } from "@/components/layout/AppRail";
import { TaskSidebar } from "@/components/layout/TaskSidebar";
import { CalendarSidebar } from "@/components/layout/CalendarSidebar";
import { DetailPanel } from "@/components/layout/DetailPanel";
import { TasksView } from "@/components/modules/TasksView";
import { CalendarView } from "@/components/modules/CalendarView";
import { MatrixView } from "@/components/modules/MatrixView";
import { HabitsView } from "@/components/modules/HabitsView";
import { AppDialogs } from "@/components/dialogs/AppDialogs";

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [query]);
  return matches;
}

function AppShell() {
  const {
    data,
    srMessage,
    taskOf,
    habitOf,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    dialog,
    setUI,
    createTask,
  } = useAppStore();

  const isOverlayDetail = useMediaQuery("(max-width: 1180px)");

  const detailOpen =
    data.ui.module === "habits"
      ? Boolean(habitOf(data.ui.habitSel))
      : Boolean(taskOf(data.ui.sel));

  const showSidebar =
    data.ui.module === "tasks" || data.ui.module === "calendar";

  // Global keyboard shortcuts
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
      if (k === "n" || k === "N") {
        e.preventDefault();
        const q = document.getElementById("rike-quick") || document.getElementById("q-add-3");
        if (q) {
          q.focus();
        } else {
          setUI({ module: "tasks" });
          window.setTimeout(() => document.getElementById("rike-quick")?.focus(), 40);
        }
        return;
      }
      if (k === "/") {
        e.preventDefault();
        if (data.ui.module !== "tasks") setUI({ module: "tasks" });
        window.setTimeout(() => document.getElementById("rike-search")?.focus(), 40);
        return;
      }
      const modMap: Record<string, ModuleKey> = {
        "1": "tasks",
        "2": "calendar",
        "3": "matrix",
        "4": "habits",
      };
      if (modMap[k]) {
        setUI({ module: modMap[k] });
        return;
      }

      if (data.ui.module === "calendar") {
        const anchor = parseISO(data.ui.calDate);
        if (k === "t" || k === "T") {
          e.preventDefault();
          setUI({ calDate: todayISO() });
        } else if (k === "ArrowLeft" || k === "ArrowRight") {
          e.preventDefault();
          const dir = k === "ArrowLeft" ? -1 : 1;
          const v = data.ui.calView;
          const next =
            v === "month"
              ? iso(new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1))
              : v === "week"
                ? iso(addDays(anchor, dir * 7))
                : v === "days3"
                  ? iso(addDays(anchor, dir * 3))
                  : v === "timeline"
                    ? iso(addDays(anchor, dir * data.ui.tlSpan))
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
          if (calMap[lower]) setUI({ calView: calMap[lower] });
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [data.ui.module, data.ui.calView, data.ui.calDate, data.ui.tlSpan, detailOpen, dialog, setUI]);

  const handleMobileFab = () => {
    if (data.ui.module === "calendar") {
      const created = createTask({
        title: "",
        date: data.ui.calDate,
        endDate:
          data.ui.calView === "timeline"
            ? iso(addDays(parseISO(data.ui.calDate), 1))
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
    <div className="h-[100dvh] w-full bg-background text-foreground flex flex-col md:flex-row overflow-hidden">
      {/* Left Navigation Rail (Desktop) / Bottom Tab Bar (Mobile) */}
      <AppRail />

      {/* Context Sidebar (Desktop only) */}
      {showSidebar && (
        <aside
          aria-label={data.ui.module === "calendar" ? "日历侧边栏" : "清单侧边栏"}
          className={cn(
            "hidden md:block shrink-0 h-full border-r border-border",
            data.ui.module === "calendar" ? "w-[268px]" : "w-[252px]"
          )}
        >
          {data.ui.module === "calendar" ? <CalendarSidebar /> : <TaskSidebar />}
        </aside>
      )}

      {/* Primary Content Area */}
      <main className="flex-1 min-w-0 min-h-0 overflow-hidden pb-[calc(64px+env(safe-area-inset-bottom,0px))] md:pb-0">
        {data.ui.module === "tasks" && <TasksView />}
        {data.ui.module === "calendar" && <CalendarView />}
        {data.ui.module === "matrix" && <MatrixView />}
        {data.ui.module === "habits" && <HabitsView />}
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
            <SheetDescription className="sr-only">查看或编辑当前选中项的详细信息</SheetDescription>
            <DetailPanel />
          </SheetContent>
        </Sheet>
      )}

      {/* Mobile Sidebar Navigation Sheet */}
      <Sheet open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
        <SheetContent side="left" className="p-0 overflow-hidden">
          <SheetTitle className="sr-only">导航抽屉</SheetTitle>
          <SheetDescription className="sr-only">切换清单、过滤器或查看迷你日历</SheetDescription>
          {data.ui.module === "calendar" ? (
            <CalendarSidebar />
          ) : (
            <TaskSidebar inDrawer />
          )}
        </SheetContent>
      </Sheet>

      {/* Mobile Floating Action Button (DESIGN.md §4 FAB: 56px square, 8px radius, Teal) */}
      {(data.ui.module === "tasks" || data.ui.module === "calendar") && (
        <button
          type="button"
          aria-label="新建任务"
          onClick={handleMobileFab}
          className="md:hidden fixed right-5 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-20 grid place-items-center h-14 w-14 rounded-[8px] bg-primary text-primary-foreground shadow-[var(--shadow-float)] active:opacity-85 cursor-pointer"
        >
          <Plus className="h-6 w-6" strokeWidth={2.4} />
        </button>
      )}

      <AppDialogs />

      {/* Screen-reader live region */}
      <div className="sr-only" aria-live="polite">
        {srMessage}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <TooltipProvider delayDuration={300}>
      <AppStoreProvider>
        <AppShell />
      </AppStoreProvider>
    </TooltipProvider>
  );
}
