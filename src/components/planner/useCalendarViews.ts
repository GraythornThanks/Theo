import { useSearchParams } from "react-router-dom";
import { isNativePlatform } from "@/adapters/device";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { usePlannerStore } from "@/stores/plannerStore";
import type { CalendarView } from "@/types/domain";

export const CALENDAR_VIEWS = [
  { value: "month", label: "月", shortcut: "m" },
  { value: "week", label: "周", shortcut: "w", className: "hidden sm:inline-flex" },
  { value: "days3", label: "3 日", shortcut: "d" },
  { value: "timeline", label: "时间线", shortcut: "l" },
  { value: "agenda", label: "日程", shortcut: "a" },
] satisfies { value: CalendarView; label: string; shortcut: string; className?: string }[];

const DESKTOP_WEB_VIEWS = CALENDAR_VIEWS.filter((v) => v.value !== "agenda");

// Keep the toolbar, deep links and keyboard shortcuts on the same set of views.
export function useCalendarViews() {
  const mobile = useMediaQuery("(width < 768px)");
  return mobile || isNativePlatform() ? CALENDAR_VIEWS : DESKTOP_WEB_VIEWS;
}

export function useChangeCalendarView() {
  const [, setSearchParams] = useSearchParams();
  const setUI = usePlannerStore((s) => s.setUI);
  const scope = usePlannerStore((s) => s.ui.tlScope);

  return (view: CalendarView, date?: string) => {
    setUI(date ? { calView: view, calDate: date } : { calView: view });
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("view", view);
      if (view === "timeline" && scope !== "all") next.set("scope", scope);
      else next.delete("scope");
      return next;
    }, { replace: true });
  };
}
