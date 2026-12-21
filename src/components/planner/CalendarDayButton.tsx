import type { ReactNode } from "react";
import { useLongPress } from "@/lib/useLongPress";
import { mdLabel, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

interface CalendarDayButtonProps {
  date: string;
  count: number;
  selected: boolean;
  lunarLabel?: string;
  onPick: (date: string) => void;
  onAdd: (date: string) => void;
  className?: string;
  children: ReactNode;
}

/** Use the same day target for mouse, touch and keyboard. Leave scrolling native. */
export function CalendarDayButton({
  date, count, selected, lunarLabel, onPick, onAdd, className, children,
}: CalendarDayButtonProps) {
  const press = useLongPress({
    id: date,
    onClick: () => onPick(date),
    onHold: () => onAdd(date),
    onDoubleClick: () => onAdd(date),
  });

  return (
    <button
      type="button"
      data-calendar-day={date}
      aria-label={`${mdLabel(date)}，${count} 项日程`}
      aria-pressed={selected}
      title={lunarLabel}
      aria-description={lunarLabel}
      aria-current={date === todayISO() ? "date" : undefined}
      className={cn("select-none [touch-action:pan-y_pinch-zoom] cursor-pointer [-webkit-touch-callout:none]", className)}
      {...press}
    >
      {children}
    </button>
  );
}
