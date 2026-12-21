import type { Task } from "@/types/domain";

export const WEEK_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;
export const WEEK_SHORT = ["日", "一", "二", "三", "四", "五", "六"] as const;
export const WEEK_MON_FIRST = ["一", "二", "三", "四", "五", "六", "日"] as const;
export const CN_MONTH = [
  "一月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "十一月", "十二月",
] as const;

export const pad = (n: number): string => String(n).padStart(2, "0");
export const clamp = (v: number, a: number, b: number): number =>
  Math.min(b, Math.max(a, v));

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
}

/** Local YYYY-MM-DD formatting (never UTC-shifted). */
export function iso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Strict local-date parsing (never new Date("YYYY-MM-DD")). */
export function parseISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

export function addDaysISO(ds: string, n: number): string {
  return iso(addDays(parseISO(ds), n));
}

/** Keep the selected day where possible, clamping the 29th–31st to a shorter month. */
export function calendarMonthDate(anchor: Date, year: number, month: number): string {
  const last = new Date(year, month + 1, 0).getDate();
  return iso(new Date(year, month, Math.min(last, anchor.getDate())));
}

export function todayISO(): string {
  return iso(new Date());
}

export function isValidDay(ds: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(ds) && iso(parseISO(ds)) === ds;
}

/** DST-safe integer day difference (a - b) using UTC midnight epoch days. */
export function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
}

/** Monday-start week anchor. */
export function startOfWeek(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 86_400_000 + 1) / 7);
}

export function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function fromMin(m: number): string {
  return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
}

export function endText(m: number): string {
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function nowMin(): number {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
}

export function mdLabel(s: string): string {
  const d = parseISO(s);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function durText(m: number): string {
  if (m < 60) return `${m} 分钟`;
  return m % 60 ? `${(m / 60).toFixed(1)} 小时` : `${m / 60} 小时`;
}

export function weekendRange(base: Date = new Date()): [string, string] {
  const d = base.getDay();
  const sat = d === 0 ? addDays(base, -1) : addDays(base, 6 - d);
  return [iso(sat), iso(addDays(sat, 1))];
}

/** A scheduling shortcut should never move an open task into the past on Sunday. */
export function taskDatePresets(now = new Date()) {
  return [
    ["今天", iso(now)],
    ["明天", iso(addDays(now, 1))],
    [now.getDay() === 0 ? "下周六" : "周末", iso(addDays(now, 6 - now.getDay()))],
    ["下周一", iso(addDays(startOfWeek(now), 7))],
  ] as const;
}

/* ================= Multi-day Task Helpers ================= */

export function effectiveEndDate(t: Pick<Task, "date" | "endDate">): string | null {
  if (!t.date) return null;
  if (t.endDate && t.endDate >= t.date) return t.endDate;
  return t.date;
}

export function spanDays(t: Pick<Task, "date" | "endDate">): number {
  const end = effectiveEndDate(t);
  if (!t.date || !end) return 1;
  return Math.max(1, diffDays(end, t.date) + 1);
}

export function isMultiDay(t: Pick<Task, "date" | "endDate">): boolean {
  return spanDays(t) > 1;
}

export function coversDate(t: Pick<Task, "date" | "endDate">, ds: string): boolean {
  const end = effectiveEndDate(t);
  return Boolean(t.date && end && ds >= t.date && ds <= end);
}

export function isLate(t: Pick<Task, "kind" | "done" | "date" | "endDate">, refToday = todayISO()): boolean {
  if (t.kind === "event" || t.done || !t.date) return false;
  const end = effectiveEndDate(t)!;
  return end < refToday;
}

export function shouldCarryOver(task: Task, today = todayISO()): boolean {
  return !task.carryoverIgnored && isLate(task, today);
}

export function shiftTaskDays(
  t: Pick<Task, "date" | "endDate">,
  deltaDays: number
): { date: string | null; endDate: string | null } {
  if (!t.date) return { date: null, endDate: null };
  const nextStart = addDaysISO(t.date, deltaDays);
  const nextEnd =
    t.endDate && t.endDate >= t.date ? addDaysISO(t.endDate, deltaDays) : null;
  return { date: nextStart, endDate: nextEnd };
}

/* ================= Lunar Calendar (Intl zh-CN-u-ca-chinese) ================= */

const LDAYS = [
  "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];

const lunarFmt = (() => {
  try {
    return new Intl.DateTimeFormat("zh-CN-u-ca-chinese", {
      month: "long",
      day: "numeric",
    });
  } catch {
    return null;
  }
})();

const lunarCache = new Map<string, { month: string; day: string } | null>();

export function lunar(d: Date): { month: string; day: string } | null {
  if (!lunarFmt) return null;
  const k = iso(d);
  if (lunarCache.has(k)) return lunarCache.get(k) ?? null;
  let r: { month: string; day: string } | null = null;
  try {
    const parts = lunarFmt.formatToParts(d);
    const month = parts.find((p) => p.type === "month")?.value ?? "";
    let day = parts.find((p) => p.type === "day")?.value ?? "";
    if (/^\d+$/.test(day)) day = LDAYS[+day - 1] ?? day;
    r = { month, day };
  } catch {
    r = null;
  }
  lunarCache.set(k, r);
  return r;
}

export function lunarShort(d: Date): string {
  const l = lunar(d);
  if (!l) return "";
  return l.day === "初一" ? l.month : l.day;
}

/* ================= Human-Readable Labels ================= */

export function dayWord(s: string, refToday = todayISO()): string {
  const d = diffDays(s, refToday);
  if (d === 0) return "今天";
  if (d === 1) return "明天";
  if (d === 2) return "后天";
  if (d === -1) return "昨天";
  return `${mdLabel(s)} ${WEEK_CN[parseISO(s).getDay()]}`;
}

export const ALL_DAY_NOTICE_TIME = "09:00";

export function suggestNoticeTime(day: string): string {
  return day === todayISO()
    ? fromMin(Math.min(1439, (Math.floor(nowMin() / 15) + 1) * 15))
    : ALL_DAY_NOTICE_TIME;
}

/** A multi-day notice fires once, on its first day in the device's local time. */
export function noticeAt(day: string, time?: string | null): number {
  const [hour, minute] = (time || ALL_DAY_NOTICE_TIME).split(":").map(Number);
  return parseISO(day).setHours(hour, minute, 0, 0);
}

export function whenLabel(
  t: Pick<Task, "kind" | "date" | "endDate" | "time" | "done">,
  refToday = todayISO()
): { text: string; late: boolean } {
  if (!t.date) return { text: "", late: false };
  const span = spanDays(t);
  const end = effectiveEndDate(t)!;
  if (span > 1) {
    const late = isLate(t, refToday);
    const sLabel = diffDays(t.date, refToday) === 0 ? "今天" : mdLabel(t.date);
    const eLabel = diffDays(end, refToday) === 0 ? "今天" : mdLabel(end);
    return { text: `${sLabel}–${eLabel} · ${span}天`, late };
  }
  const d = diffDays(t.date, refToday);
  const time = t.time || (t.kind === "event" && d >= 0 ? ALL_DAY_NOTICE_TIME : "");
  if (isLate(t, refToday)) return { text: d === -1 ? "昨天" : `${-d} 天前`, late: true };
  if (d === 0) return { text: time || "今天", late: false };
  if (d === 1) return { text: "明天" + (time ? " " + time : ""), late: false };
  if (d > 1 && d < 7)
    return { text: WEEK_CN[parseISO(t.date).getDay()] + (time ? " " + time : ""), late: false };
  return { text: mdLabel(t.date) + (t.kind === "event" && time ? " " + time : ""), late: false };
}

export function dateText(
  date: string | null,
  endDate: string | null,
  time: string | null,
  dur: number,
  refToday = todayISO()
): string {
  if (!date) return "";
  if (endDate && endDate > date) {
    const span = diffDays(endDate, date) + 1;
    const shortDay = (s: string) => {
      const diff = diffDays(s, refToday);
      if (diff === 0) return "今天";
      if (diff === 1) return "明天";
      if (diff === -1) return "昨天";
      return mdLabel(s);
    };
    return `${shortDay(date)}–${shortDay(endDate)} · ${span}天`;
  }
  let s = dayWord(date, refToday);
  if (time) s += ` ${time}–${endText(Math.min(24 * 60, toMin(time) + (dur || 60)))}`;
  return s;
}

/* ================= Natural Language Quick-Add Parser ================= */

const CN_DOW: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0,
};

export interface QuickContext {
  date?: string | null;
  endDate?: string | null;
  pri?: 0 | 1 | 2 | 3;
  tags?: string[];
  list?: string;
  section?: string | null;
}

export interface ParsedQuick {
  title: string;
  date: string | null;
  endDate: string | null;
  time: string | null;
  pri: 0 | 1 | 2 | 3;
  tags: string[];
  list: string;
  section: string | null;
}

export function parseQuick(
  raw: string,
  ctx: QuickContext = {},
  baseNow: Date = new Date()
): ParsedQuick {
  const refToday = iso(baseNow);
  let s = ` ${raw} `;
  const out: ParsedQuick = {
    title: "",
    date: ctx.date ?? null,
    endDate: ctx.endDate ?? null,
    time: null,
    pri: ctx.pri ?? 0,
    tags: [...(ctx.tags ?? [])],
    list: ctx.list ?? "inbox",
    section: ctx.section ?? null,
  };
  let dateHit = false;

  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void): boolean => {
    const m = s.match(re);
    if (m) {
      fn(m);
      s = s.replace(m[0], " ");
      return true;
    }
    return false;
  };

  // Priority: !高 !中 !低 !0-3
  take(/[!！](高|中|低|[0-3])/, (m) => {
    const map: Record<string, 0 | 1 | 2 | 3> = { 高: 3, 中: 2, 低: 1 };
    out.pri = map[m[1]] ?? (Number(m[1]) as 0 | 1 | 2 | 3);
  });

  // Tags: #标签
  s = s.replace(/[#＃]([^\s#＃]+)/g, (_, tag: string) => {
    if (!out.tags.includes(tag)) out.tags.push(tag);
    return " ";
  });

  // Multi-day explicit range: 12月15日-12月18日 / 12月15日到18日
  take(
    /(\d{1,2})月(\d{1,2})[日号]?\s*(?:[-~–—至到])\s*(?:(\d{1,2})月)?(\d{1,2})[日号]?/,
    (m) => {
      const m1 = +m[1];
      const d1 = +m[2];
      const m2 = m[3] ? +m[3] : m1;
      const d2 = +m[4];
      const start = new Date(baseNow.getFullYear(), m1 - 1, d1);
      if (iso(start) < refToday) start.setFullYear(start.getFullYear() + 1);
      const end = new Date(start.getFullYear(), m2 - 1, d2);
      if (iso(end) < iso(start)) end.setFullYear(end.getFullYear() + 1);
      out.date = iso(start);
      out.endDate = iso(end) > iso(start) ? iso(end) : null;
      dateHit = true;
    }
  );

  // Multi-day weekday range: 周一到周四 / 周二-周五
  if (!dateHit) {
    take(
      /(?:周|星期|礼拜)([一二三四五六日天])\s*(?:[-~–—至到])\s*(?:周|星期|礼拜)?([一二三四五六日天])/,
      (m) => {
        const startDow = CN_DOW[m[1]];
        const endDow = CN_DOW[m[2]];
        const start = addDays(baseNow, (startDow - baseNow.getDay() + 7) % 7);
        const span = (endDow - startDow + 7) % 7;
        const end = addDays(start, span);
        out.date = iso(start);
        out.endDate = span > 0 ? iso(end) : null;
        dateHit = true;
      }
    );
  }

  let pm = false;
  if (!dateHit) {
    const rel: Record<string, number> = {
      今天: 0, 今晚: 0, 明天: 1, 明晚: 1, 后天: 2, 大后天: 3,
    };
    take(/(大后天|后天|明天|明晚|今天|今晚)/, (m) => {
      out.date = iso(addDays(baseNow, rel[m[1]]));
      dateHit = true;
      pm = m[1].endsWith("晚");
    });
  }

  if (!dateHit) {
    take(/(下)?(?:周|星期|礼拜)([一二三四五六日天])/, (m) => {
      const target = CN_DOW[m[2]];
      let d: Date;
      if (m[1]) {
        d = addDays(startOfWeek(baseNow), 7 + (target === 0 ? 6 : target - 1));
      } else {
        d = addDays(baseNow, (target - baseNow.getDay() + 7) % 7);
      }
      out.date = iso(d);
      dateHit = true;
    });
  }

  if (!dateHit) {
    take(/(\d{1,2})月(\d{1,2})[日号]?/, (m) => {
      const d = new Date(baseNow.getFullYear(), +m[1] - 1, +m[2]);
      if (iso(d) < refToday) d.setFullYear(d.getFullYear() + 1);
      out.date = iso(d);
      dateHit = true;
    });
  }

  // Multi-day duration phrase: 持续3天 / 连做4天 / 共5天 / 为期3天
  take(/(?:持续|连做|为期|共)\s*(\d{1,2})\s*天/, (m) => {
    const days = clamp(+m[1], 1, 60);
    if (!out.date) out.date = refToday;
    out.endDate = days > 1 ? addDaysISO(out.date, days - 1) : null;
  });

  // Time: HH:mm or 晚上8点半
  const hasTime =
    take(/(\d{1,2})[:：](\d{2})/, (m) => {
      const h = clamp(+m[1], 0, 23);
      out.time = `${pad(h)}:${pad(clamp(+m[2], 0, 59))}`;
    }) ||
    take(/(早上|上午|中午|下午|晚上)?(\d{1,2})点(半|(\d{1,2})分?)?/, (m) => {
      let h = +m[2];
      if ((["下午", "晚上"].includes(m[1] ?? "") || pm) && h < 12) h += 12;
      if (m[1] === "中午" && h < 11) h += 12;
      out.time = `${pad(clamp(h, 0, 23))}:${pad(
        m[3] === "半" ? 30 : clamp(+m[4] || 0, 0, 59)
      )}`;
    });

  if (hasTime && !out.date) out.date = refToday;

  out.title = s.replace(/\s+/g, " ").trim();
  return out;
}
