import { useRef, useState, type TouchEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { calendarMonthDate, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { usePlannerStore } from "@/stores/plannerStore";

export function MonthJump({ anchor }: { anchor: Date }) {
  const setUI = usePlannerStore((s) => s.setUI);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(String(anchor.getFullYear()));
  const valid = /^[1-9]\d{3}$/.test(year);
  const select = (calDate: string) => {
    setOpen(false);
    setUI({ calDate });
  };
  return (
    <Popover open={open} onOpenChange={(next) => {
      if (next) setYear(String(anchor.getFullYear()));
      setOpen(next);
    }}>
      <PopoverTrigger asChild>
        <button type="button" title="跳转到指定年月"
          className="inline-flex items-center gap-1 rounded-md font-semibold tracking-tight tabular-nums whitespace-nowrap cursor-pointer min-h-11 text-[19px] max-[420px]:text-[17px] max-[350px]:text-[15px] md:min-h-0 md:text-[26px]">
          {anchor.getFullYear()}年{anchor.getMonth() + 1}月
          <ChevronDown className="size-4 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label="跳转到指定年月" collisionPadding={8} className="space-y-3">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="icon" className="touch-target" aria-label="上一年"
            disabled={!valid || Number(year) <= 1000} onClick={() => setYear(String(Number(year) - 1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <label className="flex items-center gap-1 font-semibold">
            <input aria-label="年份" inputMode="numeric" value={year} maxLength={4}
              onFocus={(e) => e.target.select()} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))}
              className="h-9 w-20 rounded-[6px] bg-muted text-center tabular-nums" />年
          </label>
          <Button variant="ghost" size="icon" className="touch-target" aria-label="下一年"
            disabled={!valid || Number(year) >= 9999} onClick={() => setYear(String(Number(year) + 1))}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {Array.from({ length: 12 }, (_, m) => {
            const active = Number(year) === anchor.getFullYear() && m === anchor.getMonth();
            return (
              <Button key={m} size="sm" variant="ghost" aria-pressed={active} disabled={!valid}
                className={cn("touch-target px-1", active && "ic-selected bg-[var(--pastel-mint)] text-foreground")}
                onClick={() => select(calendarMonthDate(anchor, Number(year), m))}>
                {m + 1}月
              </Button>
            );
          })}
        </div>
        <Button variant="outline" size="sm" className="touch-target w-full" onClick={() => select(todayISO())}>
          回到本月
        </Button>
      </PopoverContent>
    </Popover>
  );
}

/** Restrict the gesture to dates, leaving draggable items and the daily list alone. */
export function useMonthSwipe(onShift: (direction: -1 | 1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart(e: TouchEvent) {
      const point = e.touches[0];
      start.current = e.touches.length === 1 && (e.target as Element).closest("[data-calendar-day]")
        ? { x: point.clientX, y: point.clientY } : null;
    },
    onTouchMove(e: TouchEvent) {
      const p = start.current;
      if (p && (e.touches.length !== 1 || Math.abs(e.touches[0].clientY - p.y) > 40)) {
        start.current = null;
      }
    },
    onTouchEnd(e: TouchEvent) {
      const p = start.current;
      start.current = null;
      if (!p || e.defaultPrevented || e.touches.length) return;
      const dx = e.changedTouches[0].clientX - p.x;
      const dy = e.changedTouches[0].clientY - p.y;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.6) onShift(dx < 0 ? 1 : -1);
    },
    onTouchCancel() { start.current = null; },
  };
}
