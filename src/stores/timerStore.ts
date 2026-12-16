import { useSyncExternalStore } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import {
  acquireWakeLock,
  cancelTimerNotification,
  playTimerChime,
  releaseWakeLock,
  scheduleTimerNotification,
  triggerHaptic,
} from "@/adapters/device";
import { storage } from "@/adapters/storage";
import { uid } from "@/lib/dates";
import { toast } from "./toastStore";

export type CookingTimerStatus = "running" | "paused";

export interface CookingTimer {
  id: string;
  key: string;
  recipeId: string;
  recipeTitle: string;
  stepNo: number;
  stepLabel: string;
  label: string;
  durationSec: number;
  remainingSec: number;
  status: CookingTimerStatus;
  paused: boolean;
  endsAtMs: number | null;
  startedAtMs: number;
}

export interface ExpiredTimerAlert {
  timerId: string;
  recipeId: string;
  recipeTitle: string;
  stepNo?: number;
  stepLabel: string;
}

export function makeTimerKey(recipeId: string, segKey: string): string {
  return `${recipeId}::${segKey}`;
}

export function formatTimerSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatClock(sec: number): string {
  return formatTimerSeconds(sec);
}

interface TimerStoreState {
  timers: CookingTimer[];
  pageForceAwake: boolean;
  keepScreenAwake: boolean;
  expiredAlert: ExpiredTimerAlert | null;
  startTimer: (params: {
    recipeId: string;
    recipeTitle: string;
    stepLabel: string;
    durationSec: number;
    stepNo?: number;
    segKey?: string;
    label?: string;
  }) => CookingTimer;
  tapRecipeTimeTag: (params: {
    recipeId: string;
    recipeTitle: string;
    stepNo: number;
    segKey: string;
    label: string;
    seconds: number;
  }) => Promise<void>;
  getTimer: (recipeId: string, segKey: string) => CookingTimer | undefined;
  setPageKeepAwake: (enable: boolean) => Promise<void>;
  pauseTimer: (idOrKey: string) => void;
  resumeTimer: (idOrKey: string) => void;
  togglePause: (idOrKey: string) => void;
  addSeconds: (idOrKey: string, deltaSec: number) => void;
  cancelTimer: (idOrKey: string) => void;
  removeTimer: (idOrKey: string) => void;
  dismissExpiredAlert: () => void;
  tick: () => void;
  resetStore: () => void;
}

let tickerHandle: ReturnType<typeof setInterval> | null = null;

function normalizeLoadedTimer(raw: Partial<CookingTimer>, now: number): CookingTimer | null {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  const paused = raw.paused ?? raw.status === "paused";
  const status: CookingTimerStatus = paused ? "paused" : "running";
  const remainingSec =
    !paused && raw.endsAtMs
      ? Math.max(0, Math.ceil((raw.endsAtMs - now) / 1000))
      : Math.max(0, Number(raw.remainingSec) || 0);
  if (remainingSec <= 0) return null;
  return {
    id: raw.id,
    key: raw.key || raw.id,
    recipeId: raw.recipeId || "",
    recipeTitle: raw.recipeTitle || "菜谱计时",
    stepNo: raw.stepNo ?? 1,
    stepLabel: raw.stepLabel || raw.label || "",
    label: raw.label || raw.stepLabel || "",
    durationSec: Math.max(1, Number(raw.durationSec) || remainingSec),
    remainingSec,
    status,
    paused,
    endsAtMs: paused ? null : (raw.endsAtMs ?? now + remainingSec * 1000),
    startedAtMs: raw.startedAtMs ?? now,
  };
}

function loadInitialTimers(): CookingTimer[] {
  const raw = storage.getTimersRaw();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Partial<CookingTimer>[];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed
      .map((item) => normalizeLoadedTimer(item, now))
      .filter((t): t is CookingTimer => Boolean(t));
  } catch {
    return [];
  }
}

function persistTimers(timers: CookingTimer[]): void {
  if (!timers.length) {
    storage.clearTimers();
  } else {
    storage.setTimersRaw(JSON.stringify(timers));
  }
}

function ensureTicker(hasRunning: boolean, tickFn: () => void): void {
  if (hasRunning && !tickerHandle) {
    tickerHandle = setInterval(tickFn, 500);
  } else if (!hasRunning && tickerHandle) {
    clearInterval(tickerHandle);
    tickerHandle = null;
  }
}

function matchesTimer(t: CookingTimer, idOrKey: string): boolean {
  return t.id === idOrKey || t.key === idOrKey;
}

type UseBoundClientStore<T> = {
  (): T;
  <U>(selector: (state: T) => U): U;
} & StoreApi<T>;

const timerStoreApi = createStore<TimerStoreState>((set, get) => {
  const syncTicker = (timers: CookingTimer[]) => {
    const hasRunning = timers.some((t) => t.status === "running");
    ensureTicker(hasRunning, () => get().tick());
  };

  const syncWakeLock = async () => {
    const { pageForceAwake, timers, keepScreenAwake } = get();
    const hasRunning = timers.some((t) => t.status === "running" && t.remainingSec > 0);
    const shouldWake = pageForceAwake || hasRunning;
    if (shouldWake && !keepScreenAwake) {
      await acquireWakeLock();
      set({ keepScreenAwake: true });
    } else if (!shouldWake && keepScreenAwake) {
      await releaseWakeLock();
      set({ keepScreenAwake: false });
    }
  };

  const initialTimers = loadInitialTimers();

  const store: TimerStoreState = {
    timers: initialTimers,
    pageForceAwake: false,
    keepScreenAwake: false,
    expiredAlert: null,

    startTimer: ({ recipeId, recipeTitle, stepLabel, durationSec, stepNo = 1, segKey, label }) => {
      const safeDur = Math.max(5, Math.round(durationSec));
      const now = Date.now();
      const endsAtMs = now + safeDur * 1000;
      const id = uid();
      const key = segKey ? makeTimerKey(recipeId, segKey) : id;
      const timer: CookingTimer = {
        id,
        key,
        recipeId,
        recipeTitle,
        stepNo,
        stepLabel,
        label: label || stepLabel,
        durationSec: safeDur,
        remainingSec: safeDur,
        status: "running",
        paused: false,
        endsAtMs,
        startedAtMs: now,
      };
      const next = [...get().timers, timer];
      set({ timers: next });
      persistTimers(next);
      syncTicker(next);
      void syncWakeLock();
      void triggerHaptic("light");
      void scheduleTimerNotification({
        timerId: timer.id,
        title: `计时完成：${recipeTitle}`,
        body: stepLabel || "烹饪步骤计时已到",
        fireAtMs: endsAtMs,
      });
      return timer;
    },

    tapRecipeTimeTag: async ({ recipeId, recipeTitle, stepNo, segKey, label, seconds }) => {
      const key = makeTimerKey(recipeId, segKey);
      const existing = get().timers.find((t) => t.key === key);
      if (existing) {
        get().togglePause(existing.id);
        return;
      }
      const stepLabel = `步骤 ${stepNo} · ${label}`;
      get().startTimer({
        recipeId,
        recipeTitle,
        stepNo,
        segKey,
        stepLabel,
        label,
        durationSec: seconds,
      });
      toast(`已开启计时 ${formatClock(seconds)}`);
    },

    getTimer: (recipeId, segKey) => {
      const key = makeTimerKey(recipeId, segKey);
      return get().timers.find((t) => t.key === key);
    },

    setPageKeepAwake: async (enable) => {
      set({ pageForceAwake: enable });
      await syncWakeLock();
    },

    pauseTimer: (idOrKey) => {
      const now = Date.now();
      let pausedTarget: CookingTimer | null = null;
      const next = get().timers.map((t) => {
        if (!matchesTimer(t, idOrKey) || t.status !== "running") return t;
        const remainingSec = t.endsAtMs
          ? Math.max(1, Math.ceil((t.endsAtMs - now) / 1000))
          : t.remainingSec;
        pausedTarget = {
          ...t,
          status: "paused" as const,
          paused: true,
          remainingSec,
          endsAtMs: null,
        };
        return pausedTarget;
      });
      if (!pausedTarget) return;
      const target = pausedTarget as CookingTimer;
      set({ timers: next });
      persistTimers(next);
      syncTicker(next);
      void cancelTimerNotification(target.id);
      void syncWakeLock();
    },

    resumeTimer: (idOrKey) => {
      const now = Date.now();
      let resumed: CookingTimer | null = null;
      const next = get().timers.map((t) => {
        if (!matchesTimer(t, idOrKey) || t.status !== "paused") return t;
        const endsAtMs = now + Math.max(1, t.remainingSec) * 1000;
        resumed = { ...t, status: "running" as const, paused: false, endsAtMs };
        return resumed;
      });
      if (!resumed) return;
      const target = resumed as CookingTimer;
      set({ timers: next });
      persistTimers(next);
      syncTicker(next);
      void syncWakeLock();
      void scheduleTimerNotification({
        timerId: target.id,
        title: `计时完成：${target.recipeTitle}`,
        body: target.stepLabel || "烹饪步骤计时已到",
        fireAtMs: target.endsAtMs ?? now + 1000,
      });
    },

    togglePause: (idOrKey) => {
      const target = get().timers.find((t) => matchesTimer(t, idOrKey));
      if (!target) return;
      if (target.status === "running") {
        get().pauseTimer(target.id);
        toast("已暂停计时");
      } else {
        get().resumeTimer(target.id);
        toast("继续计时");
      }
    },

    addSeconds: (idOrKey, deltaSec) => {
      const now = Date.now();
      let updated: CookingTimer | null = null;
      const next = get().timers.map((t) => {
        if (!matchesTimer(t, idOrKey)) return t;
        const remainingSec = Math.max(
          1,
          (t.status === "running" && t.endsAtMs
            ? Math.ceil((t.endsAtMs - now) / 1000)
            : t.remainingSec) + deltaSec,
        );
        const endsAtMs = t.status === "running" ? now + remainingSec * 1000 : null;
        updated = {
          ...t,
          durationSec: Math.max(t.durationSec, remainingSec),
          remainingSec,
          endsAtMs,
        };
        return updated;
      });
      if (!updated) return;
      const target = updated as CookingTimer;
      set({ timers: next });
      persistTimers(next);
      if (target.status === "running" && target.endsAtMs) {
        void cancelTimerNotification(target.id).then(() =>
          scheduleTimerNotification({
            timerId: target.id,
            title: `计时完成：${target.recipeTitle}`,
            body: target.stepLabel || "烹饪步骤计时已到",
            fireAtMs: target.endsAtMs!,
          }),
        );
      }
    },

    cancelTimer: (idOrKey) => {
      const target = get().timers.find((t) => matchesTimer(t, idOrKey));
      const next = get().timers.filter((t) => !matchesTimer(t, idOrKey));
      set({ timers: next });
      persistTimers(next);
      syncTicker(next);
      if (target) {
        void cancelTimerNotification(target.id);
      }
      void syncWakeLock();
    },

    removeTimer: (idOrKey) => {
      get().cancelTimer(idOrKey);
    },

    dismissExpiredAlert: () => set({ expiredAlert: null }),

    tick: () => {
      const now = Date.now();
      const current = get().timers;
      if (!current.length) {
        syncTicker([]);
        return;
      }
      const remaining: CookingTimer[] = [];
      let expired: ExpiredTimerAlert | null = null;
      let changed = false;

      for (const t of current) {
        if (t.status !== "running" || !t.endsAtMs) {
          remaining.push(t);
          continue;
        }
        const left = Math.ceil((t.endsAtMs - now) / 1000);
        if (left <= 0) {
          changed = true;
          expired = {
            timerId: t.id,
            recipeId: t.recipeId,
            recipeTitle: t.recipeTitle,
            stepNo: t.stepNo,
            stepLabel: t.stepLabel,
          };
        } else {
          if (left !== t.remainingSec) changed = true;
          remaining.push({ ...t, remainingSec: left });
        }
      }

      if (changed) {
        set((state) => ({
          timers: remaining,
          expiredAlert: expired ?? state.expiredAlert,
        }));
        persistTimers(remaining);
        syncTicker(remaining);
      }

      if (expired) {
        void syncWakeLock();
        playTimerChime();
        void triggerHaptic("success");
      }
    },

    resetStore: () => {
      for (const t of get().timers) {
        void cancelTimerNotification(t.id);
      }
      if (tickerHandle) {
        clearInterval(tickerHandle);
        tickerHandle = null;
      }
      storage.clearTimers();
      set({ timers: [], pageForceAwake: false, keepScreenAwake: false, expiredAlert: null });
      void releaseWakeLock();
    },
  };

  if (initialTimers.some((t) => t.status === "running")) {
    syncTicker(initialTimers);
  }

  return store;
});

const identitySelector = (state: TimerStoreState) => state;

const useTimerStoreHook = (<U = TimerStoreState>(
  selector?: (state: TimerStoreState) => U,
): U => {
  const sel = selector ?? (identitySelector as unknown as (state: TimerStoreState) => U);
  return useSyncExternalStore(
    timerStoreApi.subscribe,
    () => sel(timerStoreApi.getState()),
    () => sel(timerStoreApi.getState()),
  );
}) as UseBoundClientStore<TimerStoreState>;

export const useTimerStore: UseBoundClientStore<TimerStoreState> = Object.assign(
  useTimerStoreHook,
  timerStoreApi,
);
