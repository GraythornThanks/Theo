import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plannerNotices, startWebNotices, syncNativeNotices } from "@/adapters/plannerNotices";
import { useToastStore } from "@/stores/toastStore";
import type { Task } from "@/types/planner";

const native = vi.hoisted(() => ({
  getPending: vi.fn(), checkPermissions: vi.fn(), cancel: vi.fn(), schedule: vi.fn(),
}));
vi.mock("@capacitor/local-notifications", () => ({ LocalNotifications: native }));

const day = "2026-12-21";
const flight: Task = {
  id: "flight", title: "登机", kind: "event", date: day, time: "09:30", endDate: null,
  list: "inbox", section: null, dur: 60, pri: 1, notes: "", items: [], tags: [],
  done: false, doneAt: null, created: day, order: 0,
};
const kitchen = { id: 12000, title: "厨房计时器" };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(day + "T08:59:59"));
  native.getPending.mockResolvedValue({ notifications: [kitchen] });
  native.checkPermissions.mockResolvedValue({ display: "granted" });
});

afterEach(() => {
  useToastStore.getState().clear();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Planner notices", () => {
  it("only schedules opted-in anniversary reminders and uses the correct annual dates", () => {
    const record: Task = { ...flight, title: "生日", anniversary: "lunar", date: "2025-01-29" };
    expect(plannerNotices([{ ...record, time: null }])).toEqual([]);
    const notices = plannerNotices([record]);
    expect(notices[0]).toMatchObject({
      id: "flight:2027-02-06", title: "生日 · 2 周年", at: new Date("2027-02-06T09:30:00").getTime(),
    });
    expect(notices[1].id).toBe("flight:2028-01-26");
  });

  it("schedules each selected local day across years and does not backfill missed offsets", () => {
    const record: Task = { ...flight, title: "小林", anniversary: "solar", anniversaryKind: "birthday",
      date: "2000-01-01", reminderDays: [0, 1, 7] };
    const notices = plannerNotices([record]);
    expect(notices).toHaveLength(6);
    expect(new Set(notices.map((n) => n.id))).toHaveLength(6);
    expect(notices.slice(0, 3).map((n) => n.at)).toEqual(
      ["2026-12-25", "2026-12-31", "2027-01-01"].map((d) => new Date(d + "T09:30:00").getTime())
    );
    expect(notices[0].title).toContain("还有 7 天");
    expect(notices[0].title).toContain("27 岁");
    expect(notices[0].body).toContain("生日 · 2027-01-01");
    expect(notices[3].title).toContain("28 岁");
    expect(plannerNotices([record], "2026-12-27")).toEqual(notices.slice(1));
    expect(plannerNotices([{ ...record, reminderDays: [] }])).toEqual([]);
    expect(plannerNotices([{ ...record, time: null }])).toEqual([]);
  });

  it("reschedules lunar reminders independently and cancels all pending offsets when disabled", async () => {
    const record: Task = { ...flight, title: "相识", anniversary: "lunar", date: "2025-01-29", reminderDays: [1, 7] };
    await syncNativeNotices(plannerNotices([record]));
    const alarms = native.schedule.mock.calls[0][0].notifications;
    expect(alarms).toHaveLength(4);
    expect(alarms[0].schedule.at).toEqual(new Date("2027-01-30T09:30:00"));
    expect(alarms[1].schedule.at).toEqual(new Date("2027-02-05T09:30:00"));
    native.getPending.mockResolvedValue({ notifications: [kitchen, ...alarms] });
    await syncNativeNotices(plannerNotices([{ ...record, reminderDays: [1] }]));
    expect(native.schedule).toHaveBeenCalledTimes(1);
    expect(native.cancel).toHaveBeenCalledWith({ notifications: [{ id: alarms[0].id }, { id: alarms[2].id }] });
    native.getPending.mockResolvedValue({ notifications: [kitchen, alarms[1], alarms[3]] });
    await syncNativeNotices(plannerNotices([{ ...record, reminderDays: [1], time: "08:10" }]));
    const updated = native.schedule.mock.calls[1][0].notifications;
    expect(updated[0].schedule.at).toEqual(new Date("2027-02-05T08:10:00"));
    native.getPending.mockResolvedValue({ notifications: [kitchen, ...updated] });
    await syncNativeNotices(plannerNotices([{ ...record, time: null }]));
    expect(native.cancel).toHaveBeenLastCalledWith({ notifications: [{ id: updated[0].id }, { id: updated[1].id }] });
  });

  it("orders notices by local time, fires once and stops on page cleanup", () => {
    const notices = plannerNotices([
      flight, { ...flight, id: "todo", kind: "todo" },
      { ...flight, id: "past", time: "08:45" },
      { ...flight, id: "all-day", title: "休馆", time: null, endDate: "2026-12-23" },
    ]);
    expect(notices.map((n) => n.id)).toEqual(["past", "all-day", "flight"]);
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    vi.stubGlobal("document", new EventTarget());
    const stop = startWebNotices(notices);
    vi.advanceTimersByTime(999);
    expect(useToastStore.getState().toasts).toHaveLength(0);
    vi.advanceTimersByTime(1);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(useToastStore.getState().toasts.map((t) => t.message)).toEqual(["提醒 · 休馆"]);
    stop!();
    vi.advanceTimersByTime(30 * 60_000);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it("reschedules edits, handles undo and sign-out without disturbing kitchen timers", async () => {
    const notices = plannerNotices([flight]);
    await syncNativeNotices(notices);
    const [original] = native.schedule.mock.calls[0][0].notifications;
    expect(original).toMatchObject({
      title: "登机", body: day + " 09:30", schedule: { at: new Date(day + "T09:30:00") },
      extra: { taskId: "flight" },
    });
    expect(original.id).toBeGreaterThanOrEqual(1_000_000);
    native.getPending.mockResolvedValue({ notifications: [kitchen, original] });
    await syncNativeNotices(notices);
    expect(native.schedule).toHaveBeenCalledTimes(1);
    expect(native.cancel).not.toHaveBeenCalled();
    await syncNativeNotices(plannerNotices([{ ...flight, time: "10:00" }]));
    expect(native.cancel).toHaveBeenCalledWith({ notifications: [{ id: original.id }] });
    const [later] = native.schedule.mock.calls[1][0].notifications;
    expect(later.schedule.at).toEqual(new Date(day + "T10:00:00"));
    native.getPending.mockResolvedValue({ notifications: [kitchen, later] });
    await syncNativeNotices(plannerNotices([{ ...flight, kind: "todo" }]));
    expect(native.cancel).toHaveBeenLastCalledWith({ notifications: [{ id: later.id }] });
    native.getPending.mockResolvedValue({ notifications: [kitchen] });
    await syncNativeNotices(notices);
    expect(native.schedule).toHaveBeenCalledTimes(3);
    native.getPending.mockResolvedValue({ notifications: [kitchen, original] });
    await syncNativeNotices([]);
    expect(native.cancel).toHaveBeenLastCalledWith({ notifications: [{ id: original.id }] });
  });

  it("skips denied or past reminders and keeps an unchanged inexact alarm until delivery", async () => {
    const notices = plannerNotices([flight]);
    native.checkPermissions.mockResolvedValueOnce({ display: "denied" });
    await syncNativeNotices(notices);
    expect(native.schedule).not.toHaveBeenCalled();
    await syncNativeNotices(notices);
    const [alarm] = native.schedule.mock.calls[0][0].notifications;
    vi.setSystemTime(new Date(day + "T09:30:01"));
    native.getPending.mockResolvedValueOnce({ notifications: [alarm] });
    await syncNativeNotices(notices);
    await syncNativeNotices(notices);
    expect(native.cancel).not.toHaveBeenCalled();
    expect(native.schedule).toHaveBeenCalledTimes(1);
  });
});
