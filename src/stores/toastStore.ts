import { create } from "zustand";
import { uid } from "@/lib/dates";

export type ToastTone = "default" | "success" | "error";

export interface ToastEntry {
  id: string;
  message: string;
  tone: ToastTone;
  onUndo?: () => void;
  undoLabel: string;
  durationMs: number;
}

export interface ToastInput {
  message: string;
  tone?: ToastTone;
  onUndo?: () => void;
  undoLabel?: string;
  durationMs?: number;
}

interface ToastStoreState {
  toasts: ToastEntry[];
  push: (input: ToastInput | string) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

export const useToastStore = create<ToastStoreState>((set, get) => ({
  toasts: [],

  push: (input) => {
    const opts: ToastInput =
      typeof input === "string" ? { message: input } : input;
    const id = uid();
    const durationMs = opts.durationMs ?? (opts.onUndo ? 5000 : 2600);
    const entry: ToastEntry = {
      id,
      message: opts.message,
      tone: opts.tone ?? "default",
      onUndo: opts.onUndo,
      undoLabel: opts.undoLabel ?? "撤销",
      durationMs,
    };

    set((state) => ({
      toasts: [...state.toasts.slice(-2), entry],
    }));

    if (durationMs > 0) {
      const handle = setTimeout(() => {
        timers.delete(id);
        get().dismiss(id);
      }, durationMs);
      timers.set(id, handle);
    }

    return id;
  },

  dismiss: (id) => {
    const handle = timers.get(id);
    if (handle) {
      clearTimeout(handle);
      timers.delete(id);
    }
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },

  clear: () => {
    for (const handle of timers.values()) clearTimeout(handle);
    timers.clear();
    set({ toasts: [] });
  },
}));

export function toast(input: ToastInput | string, tone?: ToastTone): string {
  if (typeof input === "string") {
    return useToastStore.getState().push(tone ? { message: input, tone } : input);
  }
  return useToastStore.getState().push(tone ? { ...input, tone } : input);
}
