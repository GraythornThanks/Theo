import React, { useMemo, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { formatMealDate } from "@/core/kitchen/formatDate";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface MealDatePickerProps {
  value: string;
  onChange: (isoDate: string) => void;
  className?: string;
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIso(iso: string): Date {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

export function MealDatePicker({ value, onChange, className }: MealDatePickerProps) {
  const [open, setOpen] = useState(false);
  const initialDate = parseIso(value || toIso(new Date()));
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  const today = new Date();
  const todayIso = toIso(today);
  const isAtMinMonth =
    viewYear < today.getFullYear() ||
    (viewYear === today.getFullYear() && viewMonth <= today.getMonth());

  const presets = useMemo(() => {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const weekend = new Date(now);
    const diffToSat = (6 - now.getDay() + 7) % 7 || 7;
    weekend.setDate(now.getDate() + diffToSat);
    return [
      { label: "今天", iso: toIso(now) },
      { label: "明天", iso: toIso(tomorrow) },
      { label: "本周末", iso: toIso(weekend) },
    ];
  }, []);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const startPad = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startPad; i += 1) list.push({ iso: null, day: null });
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dt = new Date(viewYear, viewMonth, d);
      list.push({ iso: toIso(dt), day: d });
    }
    return list;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    if (delta < 0 && isAtMinMonth) return;
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const pick = (iso: string) => {
    if (iso < todayIso) return;
    onChange(iso);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          const cur = parseIso(value || todayIso);
          setViewYear(cur.getFullYear());
          setViewMonth(cur.getMonth());
          setOpen(true);
        }}
        className={cn(
          "inline-flex items-center gap-2 px-3 h-10 rounded-[6px] bg-card border border-border text-[13.5px] font-semibold text-foreground hover:border-primary/60 cursor-pointer tabular-nums transition-colors",
          className,
        )}
      >
        <Calendar className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <span>{formatMealDate(value || todayIso)}</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>哪天吃</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2">
              {presets.map((p) => {
                const active = value === p.iso;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => pick(p.iso)}
                    aria-pressed={active}
                    className={cn(
                      "h-9 rounded-[6px] text-[13px] font-semibold cursor-pointer transition-colors",
                      active
                        ? "bg-card text-foreground ic-selected"
                        : "bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                disabled={isAtMinMonth}
                onClick={() => shiftMonth(-1)}
                aria-label="上个月"
                className="grid place-items-center h-9 w-9 rounded-[6px] text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span
                className="text-[15px] font-semibold text-foreground tabular-nums"
                aria-live="polite"
              >
                {viewYear} 年 {viewMonth + 1} 月
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="下个月"
                className="grid place-items-center h-9 w-9 rounded-[6px] text-foreground hover:bg-muted cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11.5px] text-muted-foreground font-medium">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell, idx) => {
                if (!cell.iso) return <div key={`pad-${idx}`} />;
                const isPast = cell.iso < todayIso;
                const isSelected = value === cell.iso;
                const isToday = cell.iso === todayIso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={isPast}
                    onClick={() => pick(cell.iso!)}
                    aria-pressed={isSelected}
                    aria-current={isToday ? "date" : undefined}
                    className={cn(
                      "h-9 rounded-[6px] text-[13px] tabular-nums font-medium flex items-center justify-center transition-colors",
                      isPast
                        ? "text-muted-foreground/35 bg-muted/40 cursor-not-allowed"
                        : isSelected
                          ? "bg-primary text-primary-foreground font-semibold cursor-pointer"
                          : isToday
                            ? "bg-[var(--pastel-mint)] text-foreground font-semibold ic-selected cursor-pointer"
                            : "text-foreground cursor-pointer hover:bg-muted",
                    )}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default MealDatePicker;
