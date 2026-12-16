import React from "react";
import { useNavigate } from "react-router-dom";
import { Pause, Play, Plus, Timer, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatTimerSeconds, useTimerStore } from "@/stores/timerStore";

export function GlobalTimerBar() {
  const navigate = useNavigate();
  const timers = useTimerStore((s) => s.timers);
  const expiredAlert = useTimerStore((s) => s.expiredAlert);
  const pauseTimer = useTimerStore((s) => s.pauseTimer);
  const resumeTimer = useTimerStore((s) => s.resumeTimer);
  const addSeconds = useTimerStore((s) => s.addSeconds);
  const cancelTimer = useTimerStore((s) => s.cancelTimer);
  const dismissExpiredAlert = useTimerStore((s) => s.dismissExpiredAlert);

  const primary = timers[0] ?? null;

  return (
    <>
      {primary && (
        <div
          role="region"
          aria-label="烹饪计时器"
          className="fixed left-3 right-3 md:left-[84px] md:right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-4 z-40 flex justify-center pointer-events-none"
        >
          <div
            className={cn(
              "pointer-events-auto flex w-full max-w-[540px] items-center gap-2.5 rounded-[8px] px-3.5 py-2.5 text-white shadow-[var(--shadow-float)] transition-colors",
              primary.status === "running" ? "bg-[#C4483E]" : "bg-[#C98223]"
            )}
          >
            <button
              type="button"
              onClick={() => navigate(`/recipes/${encodeURIComponent(primary.recipeId)}`)}
              className="flex flex-1 min-w-0 items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-[5px]"
              title="点击回到菜谱详情"
            >
              <Timer className="h-4 w-4 shrink-0" strokeWidth={2} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold leading-tight">
                  {primary.recipeTitle}
                  {timers.length > 1 ? ` (+${timers.length - 1})` : ""}
                </div>
                <div className="truncate text-[11.5px] text-white/85 leading-tight mt-0.5">
                  {primary.stepLabel || "步骤计时中"}
                </div>
              </div>
              <span className="shrink-0 font-semibold text-[16px] tabular-nums tracking-tight">
                {formatTimerSeconds(primary.remainingSec)}
              </span>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => addSeconds(primary.id, 30)}
                className="inline-flex items-center gap-0.5 h-7 px-2 rounded-[6px] bg-white/18 hover:bg-white/28 text-[12px] font-semibold cursor-pointer tabular-nums"
                title="延长 30 秒"
              >
                <Plus className="h-3 w-3" />
                30秒
              </button>
              <button
                type="button"
                aria-label={primary.status === "running" ? "暂停计时" : "继续计时"}
                onClick={() =>
                  primary.status === "running"
                    ? pauseTimer(primary.id)
                    : resumeTimer(primary.id)
                }
                className="grid place-items-center h-7 w-7 rounded-[6px] bg-white/18 hover:bg-white/28 cursor-pointer"
              >
                {primary.status === "running" ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                aria-label="取消计时"
                onClick={() => cancelTimer(primary.id)}
                className="grid place-items-center h-7 w-7 rounded-[6px] bg-white/15 hover:bg-white/28 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={Boolean(expiredAlert)}
        onOpenChange={(open) => {
          if (!open) dismissExpiredAlert();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>计时到了</DialogTitle>
            <DialogDescription>
              {expiredAlert
                ? `「${expiredAlert.recipeTitle}」· ${expiredAlert.stepLabel || "烹饪步骤计时已完成"}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            {expiredAlert && (
              <Button
                variant="secondary"
                onClick={() => {
                  const id = expiredAlert.recipeId;
                  dismissExpiredAlert();
                  navigate(`/recipes/${encodeURIComponent(id)}`);
                }}
              >
                查看菜谱
              </Button>
            )}
            <Button onClick={dismissExpiredAlert}>知道了</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
