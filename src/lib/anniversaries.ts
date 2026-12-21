import solarLunar from "solarlunar";
import type { AnniversaryCalendar, Task } from "@/types/planner";
import { addDaysISO, calendarMonthDate, iso, isValidDay, parseISO } from "./dates";

export interface AnniversaryOccurrence {
  date: string;
  years: number;
}

function asLunar(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return solarLunar.solar2lunar(y, m, d);
}

/** The first occurrence on or after 'from'. Never backfill before the original date. */
export function nextAnniversary(
  original: string, calendar: AnniversaryCalendar, from: string
): AnniversaryOccurrence | null {
  if (!isValidDay(original) || !isValidDay(from)) return null;
  if (calendar === "lunar" && (original < "1901-01-01" || original > "2100-12-31")) return null;
  if (original >= from) return { date: original, years: 0 };
  if (calendar === "solar") {
    const start = parseISO(original);
    const occurrence = (year: number) => calendarMonthDate(start, year, start.getMonth());
    let year = Number(from.slice(0, 4));
    if (occurrence(year) < from) year++;
    return year > 9999 ? null : { date: occurrence(year), years: year - start.getFullYear() };
  }

  const source = asLunar(original);
  const current = asLunar(from);
  if (source === -1 || current === -1) return null;
  // Prefer the matching leap month, otherwise observe the regular month.
  // Start from day one because a leap month's length can differ from its regular month.
  for (let year = current.lYear; year <= Math.min(current.lYear + 1, 2100); year++) {
    const month = source.lMonth;
    const leap = source.isLeap && solarLunar.leapMonth(year) === month;
    const first = solarLunar.lunar2solar(year, month, 1, leap);
    if (first === -1) continue;
    const length = leap ? solarLunar.leapDays(year) : solarLunar.monthDays(year, month);
    const start = iso(new Date(first.cYear, first.cMonth - 1, first.cDay));
    const date = addDaysISO(start, Math.min(source.lDay, length) - 1);
    if (date >= from && date <= "2100-12-31") return { date, years: year - source.lYear };
  }
  return null;
}

/** Calendar windows are shorter than a year. Only the view receives a dated copy. */
export function projectAnniversaries(tasks: Task[], from: string, view: "calendar" | "tasks" = "calendar"): Task[] {
  return tasks.flatMap((task) => {
    if (!task.anniversary || task.kind !== "event" || !task.date) return [task];
    const next = nextAnniversary(task.date, task.anniversary, from);
    if (!next) return [];
    return [{
      ...task, date: next.date, time: view === "tasks" ? task.time : null,
      title: next.years ? `${task.title} · ${next.years} 周年` : task.title,
    }];
  });
}
