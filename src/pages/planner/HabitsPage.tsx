import React, { useEffect } from "react";
import { Check, ChevronLeft, ChevronRight, Flame, Plus, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { habitColorStyle } from "@/lib/habitColor";
import { useLongPress } from "@/lib/useLongPress";
import { usePlannerStore } from "@/stores/plannerStore";
import type { Habit } from "@/types/domain";
import {
  WEEK_CN,
  WEEK_SHORT,
  addDays,
  iso,
  mdLabel,
  parseISO,
  startOfWeek,
  todayISO,
} from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScreenTitle } from "@/components/ui/screen-title";

function isDone(h: Habit, ds: string): boolean {
  return (h.log[ds] || 0) >= h.target;
}

function calcStreak(h: Habit): number {
  let d = new Date();
  if (!isDone(h, iso(d))) d = addDays(d, -1);
  let n = 0;
  while (isDone(h, iso(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

function calcTotal(h: Habit): number {
  return Object.keys(h.log).filter((k) => isDone(h, k)).length;
}

function ProgressRing({
  fraction,
  size = 30,
  showCheck = true,
}: {
  fraction: number;
  size?: number;
  showCheck?: boolean;
}) {
  const r = 11;
  const c = 2 * Math.PI * r;
  const full = fraction >= 1;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      className="h-auto max-w-full shrink-0 -rotate-90"
    >
      <circle
        cx="14"
        cy="14"
        r={r}
        fill={full ? "var(--primary)" : "none"}
        stroke={full ? "var(--primary)" : "var(--border)"}
        strokeWidth="2.6"
      />
      {fraction > 0 && !full && (
        <circle
          cx="14"
          cy="14"
          r={r}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeDasharray={`${(fraction * c).toFixed(1)} ${c.toFixed(1)}`}
        />
      )}
      {full && showCheck && (
        <path
          transform="rotate(90 14 14)"
          d="m9.6 14.3 3 3 5.9-6.3"
          fill="none"
          stroke="var(--primary-foreground)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

function HabitCounter({ habit, day }: { habit: Habit; day: string }) {
  const setDialog = usePlannerStore((s) => s.setDialog);
  const toggleHabitCheck = usePlannerStore((s) => s.toggleHabitCheck);
  const count = habit.log[day] ?? 0;
  const done = count >= habit.target;
  const progress = `${count}/${habit.target} ${habit.unit || "次"}`;
  const edit = () => setDialog({ kind: "habit-count", id: habit.id, day });
  const press = useLongPress({
    id: habit.id + day,
    onClick: done ? edit : () => toggleHabitCheck(habit.id, day),
    onHold: edit,
  });

  return (
    <div className="flex max-w-[46%] shrink-0 items-center gap-1">
      <button type="button" className="touch-target min-w-0 truncate px-1 text-[12.5px] text-muted-foreground tabular-nums underline decoration-dotted underline-offset-4 hover:text-foreground cursor-pointer"
        aria-label={`修改${habit.name}次数，${progress}`} title="修改次数" onClick={edit}>
        {progress}
      </button>
      <button type="button" {...press}
        aria-label={`${habit.name}：${progress}，${done ? "已达标，修改次数" : "点击加一，长按修改次数"}`}
        className="relative grid place-items-center size-10 pointer-coarse:size-11 shrink-0 cursor-pointer active:scale-90 transition-transform select-none touch-manipulation [-webkit-touch-callout:none]"
      >
        <ProgressRing fraction={count / habit.target} size={40} />
        {!done && <span className="absolute text-[12px] font-semibold tabular-nums">{count}</span>}
      </button>
    </div>
  );
}

export function HabitsPage() {
  const habits = usePlannerStore((s) => s.habits);
  const ui = usePlannerStore((s) => s.ui);
  const setUI = usePlannerStore((s) => s.setUI);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const toggleHabitCheck = usePlannerStore((s) => s.toggleHabitCheck);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = "习惯打卡 | Theo";
    }
  }, []);

  const selDate = ui.habitDate;
  const td = todayISO();
  const ws = startOfWeek(parseISO(selDate));
  const weekDays = Array.from({ length: 7 }, (_, i) => iso(addDays(ws, i)));
  const doneCount = habits.filter((h) => isDone(h, selDate)).length;
  const dayName =
    selDate === td
      ? "今天"
      : `${mdLabel(selDate)} ${WEEK_CN[parseISO(selDate).getDay()]}`;

  const shiftWeek = (dir: -1 | 1) => {
    const next = iso(addDays(parseISO(selDate), dir * 7));
    setUI({ habitDate: next > td ? td : next });
  };

  return (
    <div className="h-full overflow-y-auto safe-scroll-pad">
      <div className="mx-auto max-w-[960px] px-4 sm:px-7 py-5 sm:py-6 pb-24 space-y-5">
        <header className="flex items-center justify-between gap-3">
          <ScreenTitle bold="习惯" light="打卡" />
          <Button size="sm" onClick={() => setDialog("habit")}>
            <Plus className="h-4 w-4" />
            <span>新建习惯</span>
          </Button>
        </header>

        {/* 7-Day Week Progress Strip */}
        <Card className="habit-week p-3 max-[380px]:px-1 sm:p-4">
          <div className="flex items-center gap-1 max-[380px]:gap-0 sm:gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="上一周"
              onClick={() => shiftWeek(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0 flex-1 grid grid-cols-7 sm:gap-2">
              {weekDays.map((ds) => {
                const dd = parseISO(ds);
                const future = ds > td;
                const frac =
                  !future && habits.length
                    ? habits.filter((h) => isDone(h, ds)).length / habits.length
                    : 0;
                const isSelected = ds === selDate;
                const isToday = ds === td;
                return (
                  <button
                    key={ds}
                    type="button"
                    disabled={future}
                    aria-pressed={isSelected}
                    aria-label={`${mdLabel(ds)} ${WEEK_CN[dd.getDay()]}，完成 ${Math.round(
                      frac * 100
                    )}%`}
                    onClick={() => setUI({ habitDate: ds })}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-[6px] py-2 transition-shadow cursor-pointer",
                      isSelected
                        ? "bg-[var(--pastel-mint)]/55 shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
                        : "hover:bg-[var(--ic-hover)]",
                      future && "opacity-35 cursor-default hover:bg-transparent"
                    )}
                  >
                    <span
                      className={cn(
                        "text-[11.5px]",
                        isToday
                          ? "font-semibold text-primary"
                          : "text-muted-foreground"
                      )}
                    >
                      <span className="hidden min-[380px]:inline">周</span>{WEEK_SHORT[dd.getDay()]}
                    </span>
                    <span className="relative grid w-full place-items-center px-px" aria-hidden="true">
                      <ProgressRing fraction={frac} size={36} showCheck={false} />
                      <span className={cn(
                        "absolute text-[13px] leading-none tabular-nums sm:text-[14px]",
                        isToday || isSelected || frac === 1 ? "font-bold" : "font-medium",
                        frac === 1 ? "completed-day text-primary-foreground" : "text-foreground"
                      )}>
                        {dd.getDate()}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="下一周"
              disabled={iso(addDays(ws, 7)) > td}
              onClick={() => shiftWeek(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>

        {/* Summary Line */}
        <div className="flex flex-wrap items-center gap-2 px-1 text-[13.5px] text-muted-foreground">
          <span>
            {dayName}完成了{" "}
            <strong className="font-bold text-foreground tabular-nums">
              {doneCount}
            </strong>{" "}
            / <span className="tabular-nums">{habits.length}</span> 个习惯
          </span>
          {selDate !== td && (
            <>
              <span>· 当前正在补打卡</span>
              <Button
                variant="text"
                size="xs"
                onClick={() => setUI({ habitDate: td })}
              >
                回到今天
              </Button>
            </>
          )}
        </div>

        {/* 2-Column Habit Cards */}
        <div className="habit-list grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {habits.map((h) => {
            const val = h.log[selDate] || 0;
            const done = val >= h.target;
            const st = calcStreak(h);
            const selected = ui.habitSel === h.id;

            return (
              <Card
                key={h.id}
                className={cn(
                  "flex items-center gap-3.5 p-4 transition-shadow max-[360px]:gap-2 max-[360px]:p-3",
                  selected && "ic-selected"
                )}
              >
                <button
                  type="button"
                  onClick={() =>
                    setUI({
                      habitSel: selected ? null : h.id,
                      hmMonth: selDate.slice(0, 7),
                    })
                  }
                  className="flex flex-1 min-w-0 items-center gap-3.5 text-left cursor-pointer max-[360px]:gap-2"
                >
                  <span
                    style={habitColorStyle(h.pastel)}
                    className="ic-icon-tile grid place-items-center size-11 text-[21px] shrink-0"
                  >
                    {h.emoji}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-[15.5px] leading-snug font-semibold text-foreground text-balance [overflow-wrap:anywhere]">
                        {h.name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5 text-primary" />
                        <strong className="font-semibold text-foreground">
                          {calcTotal(h)}
                        </strong>{" "}
                        天
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame
                          className={cn(
                            "h-3.5 w-3.5",
                            st > 0
                              ? "text-[var(--pri-2)]"
                              : "text-[var(--ic-tertiary)]"
                          )}
                        />
                        <strong className="font-semibold text-foreground">
                          {st}
                        </strong>{" "}
                        天连续
                      </span>
                    </div>
                  </div>
                </button>

                {/* Check / Multi-Count Button */}
                {h.target > 1 ? (
                  <HabitCounter habit={h} day={selDate} />
                ) : (
                  <button
                    type="button"
                    aria-pressed={done}
                    aria-label={`打卡：${h.name}`}
                    onClick={() => toggleHabitCheck(h.id, selDate)}
                    className={cn(
                      "grid place-items-center size-10 pointer-coarse:size-11 rounded-full border-2 shrink-0 transition-all cursor-pointer active:scale-90",
                      done
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-[var(--ic-ring-rest)] text-transparent hover:border-primary hover:text-primary"
                    )}
                  >
                    <Check className="h-5 w-5" strokeWidth={2.6} />
                  </button>
                )}
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
