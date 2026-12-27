import solarLunar, { type SolarLunarResult } from "solarlunar";
import { lunarDayISO, lunarMonthLength, lunarParts } from "@/lib/anniversaries";
import { clamp } from "@/lib/dates";
import { cn } from "@/lib/utils";

// The supported civil date range cuts through the first and last lunar years.
const first = lunarParts("1901-01-01")!;
const last = lunarParts("2100-12-31")!;
const years = Array.from({ length: last.lYear - first.lYear + 1 }, (_, i) => last.lYear - i);

function dayRange(year: number, month: number, leap: boolean) {
  const min = year === first.lYear && month === first.lMonth ? first.lDay : 1;
  const max = year === last.lYear && month === last.lMonth ? last.lDay : lunarMonthLength(year, month, leap);
  return { min, max };
}

export function LunarDateInput({ value, onChange, className }: {
  value: SolarLunarResult;
  onChange: (date: string) => void;
  className: string;
}) {
  const { lYear, lMonth, lDay, isLeap } = value;
  const leapMonth = solarLunar.leapMonth(lYear);
  const months = Array.from({ length: 12 }, (_, i) => i + 1)
    .filter((m) => lYear !== first.lYear || m >= first.lMonth)
    .flatMap((m) => leapMonth === m ? [m, -m] : [m]);
  const { min, max } = dayRange(lYear, lMonth, isLeap);
  const days = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const select = (year: number, month: number, day: number, leap: boolean) => {
    if (year === first.lYear) month = Math.max(first.lMonth, month);
    const range = dayRange(year, month, leap && solarLunar.leapMonth(year) === month);
    const date = lunarDayISO(year, month, clamp(day, range.min, range.max), leap);
    if (date) onChange(date);
  };
  const field = cn(className, "px-1.5 max-[380px]:px-0.5 max-[380px]:text-[13px]");
  return (
    <div className="grid grid-cols-[1.15fr_1fr_0.9fr] gap-1.5">
      <select aria-label="农历年份" className={field} value={lYear}
        onChange={(e) => select(Number(e.target.value), lMonth, lDay, isLeap)}>
        {years.map((year) => <option key={year} value={year}>{year}年</option>)}
      </select>
      <select aria-label="农历月份" className={field} value={isLeap ? -lMonth : lMonth}
        onChange={(e) => select(lYear, Math.abs(Number(e.target.value)), lDay, Number(e.target.value) < 0)}>
        {months.map((m) => <option key={m} value={m}>{m < 0 && "闰"}{solarLunar.toChinaMonth(Math.abs(m))}</option>)}
      </select>
      <select aria-label="农历日期" className={field} value={lDay}
        onChange={(e) => select(lYear, lMonth, Number(e.target.value), isLeap)}>
        {days.map((day) => <option key={day} value={day}>{solarLunar.toChinaDay(day)}</option>)}
      </select>
    </div>
  );
}
