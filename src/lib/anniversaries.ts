import solarLunar from "solarlunar";
import { REMINDER_DAYS, type AnniversaryCalendar, type AnniversaryKind, type ReminderDay, type Task } from "@/types/planner";
import { addDaysISO, calendarMonthDate, iso, isValidDay, parseISO } from "./dates";

export interface AnniversaryOccurrence {
  date: string;
  years: number;
}

export const anniversaryLabel = (kind?: AnniversaryKind | null) => kind === "birthday" ? "生日" : "纪念日";

export function anniversaryMilestone(kind: AnniversaryKind | null | undefined, years: number) {
  if (kind === "birthday") return years ? `${years} 岁` : "出生当天";
  return years ? `${years} 周年` : "";
}

export function anniversaryTitle(task: Task, years: number) {
  const milestone = anniversaryMilestone(task.anniversaryKind, years);
  return milestone ? `${task.title} · ${milestone}` : task.title;
}

export function annualReminderDays({ time, reminderDays }: Partial<Pick<Task, "time" | "reminderDays">>): ReminderDay[] {
  if (!time) return [];
  return reminderDays ? REMINDER_DAYS.filter((d) => reminderDays.includes(d)) : [0];
}

export function lunarParts(date: string) {
  if (date < "1901-01-01" || date > "2100-12-31" || !isValidDay(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const result = solarLunar.solar2lunar(y, m, d);
  return result === -1 ? null : result;
}

export function lunarMonthLength(year: number, month: number, leap: boolean) {
  return leap ? solarLunar.leapDays(year) : solarLunar.monthDays(year, month);
}

/** The picker and yearly recurrence share the same leap and short month rules. */
export function lunarDayISO(year: number, month: number, day: number, isLeap: boolean) {
  const leap = isLeap && solarLunar.leapMonth(year) === month;
  // The library validates the day against the ordinary month even for leap months.
  const first = solarLunar.lunar2solar(year, month, 1, leap);
  if (first === -1) return null;
  const start = iso(new Date(first.cYear, first.cMonth - 1, first.cDay));
  return addDaysISO(start, Math.min(day, lunarMonthLength(year, month, leap)) - 1);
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

  const source = lunarParts(original);
  const current = lunarParts(from);
  if (!source || !current) return null;
  for (let year = current.lYear; year <= Math.min(current.lYear + 1, 2100); year++) {
    const date = lunarDayISO(year, source.lMonth, source.lDay, source.isLeap);
    if (!date) continue;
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
      ...task, date: next.date,
      time: view === "tasks" && annualReminderDays(task).includes(0) ? task.time : null,
      title: anniversaryTitle(task, next.years),
    }];
  });
}
