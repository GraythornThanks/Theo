import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { isNativePlatform } from "@/adapters/device";
import { plannerNotices, plannerNoticesEnabled, NOTICE_PERMISSION_CHANGED, startWebNotices, syncNativeNotices } from "@/adapters/plannerNotices";
import { useAuthStore } from "@/stores/authStore";
import { usePlannerStore } from "@/stores/plannerStore";

type NoticeStatus = "web" | "checking" | "enabled" | "disabled";
const NoticeStatusContext = createContext<NoticeStatus>("web");

export function useNoticeStatus() {
  return useContext(NoticeStatusContext);
}

export function PlannerNotices({ children }: { children: ReactNode }) {
  const initialized = useAuthStore((s) => s.initialized);
  const owner = useAuthStore((s) => s.authenticated && s.role === "owner");
  const offline = useAuthStore((s) => s.syncStatus === "offline");
  const tasks = usePlannerStore((s) => s.tasks);
  const [refresh, setRefresh] = useState(0);
  const [status, setStatus] = useState<NoticeStatus>(() => isNativePlatform() ? "checking" : "web");
  useEffect(() => {
    if (!owner || !isNativePlatform()) return;
    let active = true;
    const refreshNotices = () => {
      if (document.hidden) return;
      setRefresh((n) => n + 1);
      void plannerNoticesEnabled().catch(() => false).then((enabled) => {
        if (active) setStatus(enabled ? "enabled" : "disabled");
      });
    };
    refreshNotices();
    document.addEventListener("visibilitychange", refreshNotices);
    window.addEventListener(NOTICE_PERMISSION_CHANGED, refreshNotices);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshNotices);
      window.removeEventListener(NOTICE_PERMISSION_CHANGED, refreshNotices);
    };
  }, [owner]);

  useEffect(() => {
    // Do not erase persisted alarms while restoring the session or starting offline.
    if (!initialized || (!owner && offline)) return;
    const notices = owner ? plannerNotices(tasks) : [];
    if (!isNativePlatform()) return owner ? startWebNotices(notices) : undefined;
    const timer = window.setTimeout(() => void syncNativeNotices(notices), owner ? 200 : 0);
    return () => window.clearTimeout(timer);
  }, [initialized, owner, offline, tasks, refresh]);
  return <NoticeStatusContext.Provider value={status}>{children}</NoticeStatusContext.Provider>;
}
