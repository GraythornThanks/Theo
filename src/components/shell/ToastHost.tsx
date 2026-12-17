import React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToastStore } from "@/stores/toastStore";

export function ToastHost() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="系统提示"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--toast-bottom,4.75rem)+env(safe-area-inset-bottom,0px))] md:bottom-5 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          role="status"
          className={cn(
            "pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-[8px] bg-card px-3.5 py-2.5 text-[13.5px] text-card-foreground shadow-[var(--shadow-float)] border-l-[3px] pointer-coarse:gap-1 pointer-coarse:py-1 pointer-coarse:pr-1",
            item.tone === "success" && "border-l-primary",
            item.tone === "error" && "border-l-destructive",
            item.tone === "default" && "border-l-[var(--ic-ink)]"
          )}
        >
          <span className="flex-1 min-w-0 font-medium leading-snug">
            {item.message}
          </span>
          {item.onUndo && (
            <button
              type="button"
              onClick={() => {
                item.onUndo?.();
                dismiss(item.id);
              }}
              className="touch-target shrink-0 rounded-[6px] px-2.5 py-1 text-[13px] font-semibold text-foreground hover:bg-[var(--ic-hover)] active:opacity-85 cursor-pointer"
            >
              {item.undoLabel}
            </button>
          )}
          <button
            type="button"
            aria-label="关闭提示"
            onClick={() => dismiss(item.id)}
            className="touch-target shrink-0 grid place-items-center h-6 w-6 rounded-[5px] text-muted-foreground hover:bg-[var(--ic-hover)] hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
