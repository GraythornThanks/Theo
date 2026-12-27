import { LocalNotifications, type LocalNotificationSchema } from "@capacitor/local-notifications";
import { isNativePlatform } from "@/adapters/device";
import { addDaysISO, ALL_DAY_NOTICE_TIME, noticeAt, todayISO } from "@/lib/dates";
import { annualReminderDays, anniversaryLabel, anniversaryTitle, nextAnniversary } from "@/lib/anniversaries";
import { toast } from "@/stores/toastStore";
import type { Task } from "@/types/planner";

const source = "theo-planner";
export const NOTICE_PERMISSION_CHANGED = "theo-notice-permission";

/** Only request permission in response to an explicit user action. */
export async function enablePlannerNotices() {
  if (!isNativePlatform()) return;
  try {
    const permission = await LocalNotifications.checkPermissions();
    if (permission.display === "granted") return;
    const result = await LocalNotifications.requestPermissions();
    if (result.display !== "granted") {
      toast("系统通知未开启，可在手机设置中允许 Theo 发送通知。");
    } else {
      toast("本机已开启系统通知。", "success");
    }
    window.dispatchEvent(new Event(NOTICE_PERMISSION_CHANGED));
  } catch {
    toast("无法开启系统通知，事件仍保留在日历里。", "error");
  }
}

export async function plannerNoticesEnabled() {
  return (await LocalNotifications.checkPermissions()).display === "granted";
}

export function plannerNotices(tasks: Task[], today = todayISO()) {
  return tasks.flatMap((task) => {
    if (task.kind !== "event" || !task.date) return [];
    if (task.anniversary) {
      if (!task.time) return [];
      const next = nextAnniversary(task.date, task.anniversary, today);
      if (!next) return [];
      const following = nextAnniversary(task.date, task.anniversary, addDaysISO(next.date, 1));
      const offsets = annualReminderDays(task);
      const label = anniversaryLabel(task.anniversaryKind);
      return [next, following].flatMap((day) => {
        if (!day) return [];
        const title = anniversaryTitle(task, day.years);
        const subject = task.anniversaryKind === "birthday" && !title.includes("生日") ? `生日 · ${title}` : title;
        return offsets.flatMap((offset) => {
          const date = addDaysISO(day.date, -offset);
          if (date < today) return [];
          return [{
            id: `${task.id}:${day.date}${offset ? `:before-${offset}` : ""}`,
            at: noticeAt(date, task.time),
            title: offset ? `还有 ${offset} 天 · ${subject}` : subject,
            body: `${label} · ${day.date}${offset ? "" : ` ${task.time}`}`,
          }];
        });
      });
    }
    const at = noticeAt(task.date, task.time);
    return Number.isFinite(at) ? [{ id: task.id, at, title: task.title.trim() || "事件",
      body: `${task.date} ${task.time || ALL_DAY_NOTICE_TIME}` }] : [];
  }).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

type Notices = ReturnType<typeof plannerNotices>;

// Keep timer IDs and notifications from other features intact. Reconcile against
// the device so changes from another client or a previous process also take effect.
async function reconcile(notices: Notices) {
  const pending = (await LocalNotifications.getPending()).notifications;
  const existing = pending.filter((item) => item.extra?.source === source);
  const byTask = new Map(existing.map((item) => [item.extra.taskId, item]));
  const allowed = notices.length > 0 && await plannerNoticesEnabled();
  const keep = new Set<number>();
  const used = new Set(pending.map((item) => item.id));
  const add: LocalNotificationSchema[] = [];
  // The kitchen timer uses IDs below one million.
  let nextId = 1_000_000;
  if (allowed) {
    for (const notice of notices) {
      // Android may still be waiting to deliver an inexact alarm. Leave it
      // alone if unchanged, but never enqueue a new alarm for a past event.
      const item = byTask.get(notice.id);
      if (item && item.extra.at === notice.at && item.title === notice.title && item.body === notice.body) {
        keep.add(item.id);
        continue;
      }
      if (notice.at <= Date.now()) continue;
      while (used.has(nextId)) nextId++;
      add.push({
        id: nextId++, title: notice.title, body: notice.body,
        schedule: { at: new Date(notice.at), allowWhileIdle: true },
        extra: { source, taskId: notice.id, at: notice.at },
      });
    }
  }
  const cancel = existing.filter((item) => !keep.has(item.id)).map(({ id }) => ({ id }));
  if (cancel.length) await LocalNotifications.cancel({ notifications: cancel });
  if (add.length) await LocalNotifications.schedule({ notifications: add });
}

let queue = Promise.resolve();
export function syncNativeNotices(notices: Notices) {
  queue = queue.then(() => reconcile(notices)).catch(() => {
    toast("系统提醒同步失败，请检查手机通知权限。", "error");
  });
  return queue;
}

/** An open web page can show an in-app reminder even on a plain HTTP origin. */
export function startWebNotices(notices: Notices) {
  const started = Date.now();
  let index = notices.findIndex((notice) => notice.at > started);
  if (index === -1) return;
  let timer: number | undefined;
  const tick = () => {
    window.clearTimeout(timer);
    const now = Date.now();
    while (index < notices.length && notices[index].at <= now) {
      const notice = notices[index++];
      toast({ message: `提醒 · ${notice.title}`, durationMs: 10000 });
    }
    if (index < notices.length) {
      timer = window.setTimeout(tick, Math.min(notices[index].at - now, 2_000_000_000));
    }
  };
  tick();
  document.addEventListener("visibilitychange", tick);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", tick);
  };
}
