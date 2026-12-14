import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import {
  PASTEL_LABELS,
  PASTEL_ORDER,
  type PastelKey,
  type ThemeMode,
} from "@/types/domain";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";

export function AppDialogs() {
  const {
    data,
    dialog,
    setDialog,
    addList,
    addHabit,
    setTheme,
    resetDemoData,
    toasts,
    dismissToast,
  } = useAppStore();

  // New List state
  const [listName, setListName] = useState("");
  const [listEmoji, setListEmoji] = useState("📝");
  const [listPastel, setListPastel] = useState<PastelKey>("ice");

  // New Habit state
  const [habitName, setHabitName] = useState("");
  const [habitEmoji, setHabitEmoji] = useState("✨");
  const [habitTarget, setHabitTarget] = useState("1");
  const [habitUnit, setHabitUnit] = useState("");
  const [habitNote, setHabitNote] = useState("");
  const [habitPastel, setHabitPastel] = useState<PastelKey>("mint");

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!listName.trim()) return;
    addList(listName, listEmoji, listPastel);
    setListName("");
    setListEmoji("📝");
    setListPastel("ice");
    setDialog(null);
  };

  const handleCreateHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitName.trim()) return;
    addHabit({
      name: habitName.trim(),
      emoji: habitEmoji.trim() || "✨",
      pastel: habitPastel,
      target: Math.min(20, Math.max(1, Number(habitTarget) || 1)),
      unit: habitUnit.trim(),
      note: habitNote.trim(),
    });
    setHabitName("");
    setHabitEmoji("✨");
    setHabitTarget("1");
    setHabitUnit("");
    setHabitNote("");
    setHabitPastel("mint");
    setDialog(null);
  };

  return (
    <>
      {/* New List Dialog */}
      <Dialog open={dialog === "list"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <span className="font-semibold">新建</span>
              <span className="font-light">清单</span>
            </DialogTitle>
            <DialogDescription>
              创建一个新清单来归类任务，并可在日历时间线中作为独立泳道查看。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateList} className="space-y-4">
            <label className="grid gap-1.5 text-[13px] font-medium text-muted-foreground">
              名称
              <input
                required
                maxLength={20}
                autoFocus
                value={listName}
                onChange={(e) => setListName(e.target.value)}
                placeholder="例如：读书计划"
                className="h-11 rounded-[8px] border border-border bg-background px-3 text-[15px] text-foreground focus:outline-none focus:border-[var(--ic-ink)] focus:border-[1.5px]"
              />
            </label>
            <label className="grid gap-1.5 text-[13px] font-medium text-muted-foreground">
              图标（Emoji）
              <input
                maxLength={4}
                value={listEmoji}
                onChange={(e) => setListEmoji(e.target.value)}
                className="h-11 w-24 rounded-[8px] border border-border bg-background px-3 text-[16px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]"
              />
            </label>
            <fieldset className="space-y-2">
              <legend className="text-[13px] font-medium text-muted-foreground">
                泳道与图标底色
              </legend>
              <div className="flex flex-wrap gap-2">
                {PASTEL_ORDER.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setListPastel(p)}
                    className={cn(
                      "h-9 px-3 rounded-[6px] text-[13px] text-foreground cursor-pointer transition-shadow",
                      `pastel-${p}`,
                      listPastel === p
                        ? "shadow-[inset_0_0_0_1.5px_var(--ic-ink)] font-semibold"
                        : "font-medium"
                    )}
                  >
                    {PASTEL_LABELS[p]}
                  </button>
                ))}
              </div>
            </fieldset>
            <DialogFooter className="pt-2">
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                取消
              </Button>
              <Button type="submit">创建清单</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Habit Dialog */}
      <Dialog open={dialog === "habit"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <span className="font-semibold">新建</span>
              <span className="font-light">习惯</span>
            </DialogTitle>
            <DialogDescription>设定每日打卡目标，记录连续坚持的天数。</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateHabit} className="space-y-4">
            <div className="flex gap-2.5">
              <label className="grid gap-1.5 w-20 text-[13px] font-medium text-muted-foreground">
                图标
                <input
                  maxLength={4}
                  value={habitEmoji}
                  onChange={(e) => setHabitEmoji(e.target.value)}
                  className="h-11 rounded-[8px] border border-border bg-background px-3 text-center text-[16px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]"
                />
              </label>
              <label className="grid gap-1.5 flex-1 text-[13px] font-medium text-muted-foreground">
                名称
                <input
                  required
                  maxLength={16}
                  autoFocus
                  value={habitName}
                  onChange={(e) => setHabitName(e.target.value)}
                  placeholder="例如：拉伸 10 分钟"
                  className="h-11 rounded-[8px] border border-border bg-background px-3 text-[15px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="grid gap-1.5 text-[13px] font-medium text-muted-foreground">
                每天目标
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={habitTarget}
                  onChange={(e) => setHabitTarget(e.target.value)}
                  className="h-10 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground tabular-nums focus:outline-none focus:border-[var(--ic-ink)]"
                />
              </label>
              <label className="grid gap-1.5 text-[13px] font-medium text-muted-foreground">
                单位（可选）
                <input
                  maxLength={4}
                  value={habitUnit}
                  onChange={(e) => setHabitUnit(e.target.value)}
                  placeholder="次 / 杯"
                  className="h-10 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]"
                />
              </label>
            </div>
            <label className="grid gap-1.5 text-[13px] font-medium text-muted-foreground">
              提醒自己的一句话
              <input
                maxLength={40}
                value={habitNote}
                onChange={(e) => setHabitNote(e.target.value)}
                placeholder="例如：洗完澡就做"
                className="h-10 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]"
              />
            </label>
            <fieldset className="space-y-2">
              <legend className="text-[13px] font-medium text-muted-foreground">卡片底色</legend>
              <div className="flex flex-wrap gap-2">
                {PASTEL_ORDER.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setHabitPastel(p)}
                    className={cn(
                      "h-8 px-3 rounded-[6px] text-[12.5px] text-foreground cursor-pointer transition-shadow",
                      `pastel-${p}`,
                      habitPastel === p
                        ? "shadow-[inset_0_0_0_1.5px_var(--ic-ink)] font-semibold"
                        : "font-medium"
                    )}
                  >
                    {PASTEL_LABELS[p]}
                  </button>
                ))}
              </div>
            </fieldset>
            <DialogFooter className="pt-2">
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                取消
              </Button>
              <Button type="submit">添加习惯</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Settings Dialog */}
      <Dialog open={dialog === "settings"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <span className="font-semibold">偏好</span>
              <span className="font-light">设置</span>
            </DialogTitle>
            <DialogDescription>所有任务、跨日排期与习惯记录仅保存在当前浏览器本地。</DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="text-[13px] font-semibold text-muted-foreground">外观主题</div>
              <SegmentedControl<ThemeMode>
                ariaLabel="外观主题"
                value={data.ui.theme}
                onChange={setTheme}
                options={[
                  { value: "system", label: "跟随系统" },
                  { value: "light", label: "浅色" },
                  { value: "dark", label: "深色" },
                ]}
              />
            </div>

            <div className="space-y-2">
              <div className="text-[13px] font-semibold text-muted-foreground">键盘快捷键</div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px] items-center">
                <dt className="text-muted-foreground">
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">N</kbd>
                </dt>
                <dd>快速新建任务（支持「明天 持续3天」「12月15日-18日」）</dd>
                <dt className="text-muted-foreground">
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">/</kbd>
                </dt>
                <dd>全局搜索</dd>
                <dt className="text-muted-foreground">
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">1</kbd>–
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">4</kbd>
                </dt>
                <dd>切换任务、日历、四象限、习惯</dd>
                <dt className="text-muted-foreground">
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">M</kbd>{" "}
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">W</kbd>{" "}
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">D</kbd>{" "}
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">L</kbd>
                </dt>
                <dd>日历内切换月 / 周 / 3 日 / 时间线视图</dd>
                <dt className="text-muted-foreground">
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">T</kbd>{" "}
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">←</kbd>{" "}
                  <kbd className="rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[11.5px]">→</kbd>
                </dt>
                <dd>日历回到今天、翻页</dd>
              </dl>
            </div>

            <div className="space-y-2 pt-2 border-t border-border">
              <div className="text-[13px] font-semibold text-muted-foreground">本地数据</div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDialog("confirm-reset")}
              >
                恢复示例数据
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setDialog(null)}>
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Reset Dialog */}
      <Dialog open={dialog === "confirm-reset"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>恢复示例数据？</DialogTitle>
            <DialogDescription>
              当前的任务、跨日时间线排期、清单和习惯记录会被重置为示例数据，这一步不能撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                resetDemoData();
                setDialog(null);
              }}
            >
              恢复示例数据
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Undo Toast Viewport */}
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-3 rounded-[8px] bg-[var(--ic-ink)] px-4 py-2.5 text-[13.5px] font-medium text-[var(--card)] shadow-[var(--shadow-float)]"
          >
            <span>{t.message}</span>
            {t.onUndo && (
              <button
                type="button"
                onClick={() => {
                  t.onUndo?.();
                  dismissToast(t.id);
                }}
                className="rounded-[5px] bg-primary px-2.5 py-0.5 text-[12.5px] font-semibold text-primary-foreground hover:opacity-90 cursor-pointer"
              >
                撤销
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
