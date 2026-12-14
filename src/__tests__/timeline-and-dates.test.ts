import { describe, expect, it } from "vitest";
import {
  coversDate,
  diffDays,
  parseQuick,
  shiftTaskDays,
  spanDays,
} from "@/lib/dates";
import { packTimelineLane } from "@/lib/timeline-layout";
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
