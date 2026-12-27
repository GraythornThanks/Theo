import { describe, expect, it } from "vitest";
import {
  coversDate,
  diffDays,
  lunar,
  lunarShort,
  parseISO,
  parseQuick,
  shiftTaskDays,
  spanDays,
} from "@/lib/dates";
import { packTimelineLane } from "@/lib/timeline-layout";
import { lunarDayISO, lunarParts, nextAnniversary, projectAnniversaries } from "@/lib/anniversaries";
import type { Task } from "@/types/domain";

function makeTask(partial: Partial<Task>): Task {
  return {
    id: partial.id ?? "t1",
    title: partial.title ?? "测试任务",
    list: partial.list ?? "proj",
    section: partial.section ?? "产品",
    date: partial.date ?? "2026-12-14",
    endDate: partial.endDate ?? null,
    time: partial.time ?? null,
    dur: partial.dur ?? 60,
    pri: partial.pri ?? 0,
    tags: partial.tags ?? [],
    notes: partial.notes ?? "",
    items: partial.items ?? [],
    done: partial.done ?? false,
    doneAt: partial.doneAt ?? null,
    created: partial.created ?? "2026-12-10",
    order: partial.order ?? 1,
  };
}

describe("Chinese lunar calendar", () => {
  it("switches year and zodiac on New Year and finds both lengths of New Year's Eve", () => {
    expect(lunar(parseISO("2024-02-09"))?.full).toBe("农历癸卯兔年腊月三十 · 除夕");
    expect(lunar(parseISO("2026-02-16"))?.full).toBe("农历乙巳蛇年腊月廿九 · 除夕");
    expect(lunar(parseISO("2026-02-17"))?.full).toBe("农历丙午马年正月初一 · 春节");
    expect(lunar(new Date(2026, 1, 17, 23, 59))?.short).toBe("春节");
    expect(lunar(new Date(NaN))).toBeNull();
  });

  it("marks leap months without repeating festivals", () => {
    expect(lunarShort(parseISO("2025-07-25"))).toBe("闰六月");
    expect(lunarShort(parseISO("2033-12-22"))).toBe("闰冬月");
    expect(lunarShort(parseISO("2026-06-19"))).toBe("端午节");
    expect(lunar(parseISO("2028-06-27"))).toMatchObject({ month: "闰五月", short: "初五", festival: "" });
  });

  it("preserves both labels when a festival and a solar term coincide", () => {
    expect(lunar(parseISO("2026-03-20"))).toMatchObject({
      short: "龙抬头", full: "农历丙午马年二月初二 · 龙抬头 · 春分",
    });
    expect(lunarShort(parseISO("2026-09-25"))).toBe("中秋节");
    expect(lunarShort(parseISO("2026-12-22"))).toBe("冬至");
    const terms = new Set<string>();
    for (const day = new Date(2026, 0, 1); day.getFullYear() === 2026; day.setDate(day.getDate() + 1)) {
      const term = lunar(day)?.term;
      if (term) terms.add(term);
    }
    expect(terms.size).toBe(24);
  });
});

describe("Annual events", () => {
  it("counts the original date once, includes today and keeps leap days in leap years", () => {
    const next = (from: string) => nextAnniversary("2024-02-29", "solar", from);
    expect(next("2019-03-01")).toEqual({ date: "2024-02-29", years: 0 });
    expect(next("2025-02-28")).toEqual({ date: "2025-02-28", years: 1 });
    expect(next("2027-03-01")).toEqual({ date: "2028-02-29", years: 4 });
    expect(nextAnniversary("2026-02-30", "solar", "2026-02-01")).toBeNull();
  });

  it("uses lunar years and falls back to the regular month or last day", () => {
    expect(nextAnniversary("2025-01-29", "lunar", "2026-02-17")).toEqual({ date: "2026-02-17", years: 1 });
    expect(nextAnniversary("2025-01-29", "lunar", "2026-12-21")).toEqual({ date: "2027-02-06", years: 2 });
    expect(nextAnniversary("2025-07-25", "lunar", "2026-01-01")).toEqual({ date: "2026-07-14", years: 1 });
    expect(nextAnniversary("2024-02-09", "lunar", "2026-01-01")).toEqual({ date: "2026-02-16", years: 2 });
    expect(nextAnniversary("2024-02-09", "lunar", "2101-01-01")).toBeNull();
  });

  it("converts lunar input without shifting leap months, short months or the supported boundaries", () => {
    for (const date of ["1901-01-01", "2000-02-05", "2025-07-25", "2100-12-31"]) {
      const parts = lunarParts(date)!;
      expect(lunarDayISO(parts.lYear, parts.lMonth, parts.lDay, parts.isLeap)).toBe(date);
    }
    expect(lunarDayISO(2025, 6, 1, false)).toBe("2025-06-25");
    expect(lunarDayISO(2025, 6, 1, true)).toBe("2025-07-25");
    expect(lunarDayISO(2025, 6, 30, true)).toBe("2025-08-22");
    expect(lunarDayISO(2026, 6, 1, true)).toBe("2026-07-14");
  });

  it("uses the age on the observed birthday and hides an advance-only time on that day", () => {
    const birthday: Task = { ...makeTask({}), title: "家人", kind: "event", anniversaryKind: "birthday",
      anniversary: "lunar", date: "2024-02-09", time: "08:00", reminderDays: [1, 7] };
    const [first] = projectAnniversaries([birthday], "2024-02-01");
    expect(first.title).toBe("家人 · 出生当天");
    const [second] = projectAnniversaries([birthday], "2025-01-01", "tasks");
    expect(second).toMatchObject({ date: "2025-01-28", time: null, title: "家人 · 1 岁" });
    const [third] = projectAnniversaries([{ ...birthday, reminderDays: [0, 7] }], "2026-02-16", "tasks");
    expect(third).toMatchObject({ date: "2026-02-16", time: "08:00", title: "家人 · 2 岁" });
    expect(birthday).toMatchObject({ date: "2024-02-09", time: "08:00", title: "家人" });
  });

  it("renders an all-day copy without changing the stored event, reminder or ordinary tasks", () => {
    const base = makeTask({ date: "2020-12-21", title: "初见" });
    const record: Task = { ...base, kind: "event", anniversary: "solar", time: "11:00" };
    const [annual, todo] = projectAnniversaries([record, base], "2026-12-01");
    expect(annual).toMatchObject({ id: record.id, date: "2026-12-21", title: "初见 · 6 周年", time: null });
    expect(record).toMatchObject({ date: "2020-12-21", title: "初见", time: "11:00" });
    expect(todo).toBe(base);
    expect(projectAnniversaries([record], "2026-12-22", "tasks")[0]).toMatchObject({ date: "2027-12-21", time: "11:00" });
  });
});

describe("multi-day date utilities", () => {
  it("computes DST-safe day diffs and spans across month/year boundaries", () => {
    expect(diffDays("2027-01-02", "2026-12-30")).toBe(3);
    expect(spanDays({ date: "2026-12-30", endDate: "2027-01-02" })).toBe(4);
    expect(spanDays({ date: "2026-12-14", endDate: null })).toBe(1);
    expect(coversDate({ date: "2026-12-14", endDate: "2026-12-17" }, "2026-12-16")).toBe(true);
    expect(coversDate({ date: "2026-12-14", endDate: "2026-12-17" }, "2026-12-18")).toBe(false);
  });

  it("shifts multi-day tasks preserving exact duration", () => {
    const shifted = shiftTaskDays({ date: "2026-12-14", endDate: "2026-12-17" }, 3);
    expect(shifted).toEqual({ date: "2026-12-17", endDate: "2026-12-20" });
    expect(spanDays(shifted)).toBe(4);
  });
});

describe("parseQuick natural-language multi-day parser", () => {
  const base = new Date(2026, 11, 14, 10, 0); // 2026-12-14 (Monday)

  it("parses relative date + duration phrase + priority + tag", () => {
    const res = parseQuick("明天 持续3天 接口联调 #发布 !高", {}, base);
    expect(res.title).toBe("接口联调");
    expect(res.date).toBe("2026-12-15");
    expect(res.endDate).toBe("2026-12-17");
    expect(res.pri).toBe(3);
    expect(res.tags).toEqual(["发布"]);
  });

  it("parses explicit Chinese date range", () => {
    const res = parseQuick("12月15日-12月18日 UI设计", {}, base);
    expect(res.title).toBe("UI设计");
    expect(res.date).toBe("2026-12-15");
    expect(res.endDate).toBe("2026-12-18");
  });

  it("parses weekday range", () => {
    const res = parseQuick("周二到周五 灰度压测", {}, base);
    expect(res.title).toBe("灰度压测");
    expect(res.date).toBe("2026-12-15");
    expect(res.endDate).toBe("2026-12-18");
  });
});

describe("packTimelineLane non-overlapping swimlane layout", () => {
  it("packs non-overlapping tasks into row 0 and pushes overlapping tasks to row 1", () => {
    const tasks = [
      makeTask({ id: "a", date: "2026-12-14", endDate: "2026-12-16", order: 1 }),
      makeTask({ id: "b", date: "2026-12-15", endDate: "2026-12-18", order: 2 }),
      makeTask({ id: "c", date: "2026-12-17", endDate: "2026-12-18", order: 3 }),
    ];
    const packed = packTimelineLane(tasks, "2026-12-14", "2026-12-20");
    expect(packed.rowCount).toBe(2);
    const byId = Object.fromEntries(packed.bars.map((b) => [b.task.id, b]));
    expect(byId.a.row).toBe(0);
    expect(byId.b.row).toBe(1);
    expect(byId.c.row).toBe(0); // Fits after 'a' ends on Dec 16
  });

  it("clips tasks extending outside the visible window", () => {
    const tasks = [
      makeTask({ id: "wide", date: "2026-12-12", endDate: "2026-12-22" }),
    ];
    const packed = packTimelineLane(tasks, "2026-12-14", "2026-12-20");
    expect(packed.bars).toHaveLength(1);
    expect(packed.bars[0].startCol).toBe(0);
    expect(packed.bars[0].endCol).toBe(6);
    expect(packed.bars[0].clippedLeft).toBe(true);
    expect(packed.bars[0].clippedRight).toBe(true);
    expect(packed.bars[0].totalSpan).toBe(11);
  });

  it("returns rowCount 1 for empty lanes", () => {
    const packed = packTimelineLane([], "2026-12-14", "2026-12-20");
    expect(packed.bars).toHaveLength(0);
    expect(packed.rowCount).toBe(1);
  });
});
