import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { mdLabel, todayISO } from "@/lib/dates";
import {
  defaultCalendarEntryMode,
  usePlannerStore,
  type CalendarEntryDialogState,
  type CalendarEntryMode,
} from "@/stores/plannerStore";
import { toast } from "@/stores/toastStore";
import {
  PASTEL_LABELS,
  PASTEL_ORDER,
  type PastelKey,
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
import { HabitCountDialog } from "@/components/planner/HabitCountDialog";

function CalendarEntryDialog({ initial }: { initial: CalendarEntryDialogState }) {
  const setDialog = usePlannerStore((s) => s.setDialog);
  const addCalendarEntry = usePlannerStore((s) => s.addCalendarEntry);
  const today = todayISO();
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time ?? "");
  const [mode, setMode] = useState(initial.mode ?? defaultCalendarEntryMode(date, today));
  const recording = mode === "record";
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const titleInput = useRef<HTMLInputElement>(null);
  const field = "min-w-0 w-full rounded-[6px] border border-border bg-background px-3 text-[15px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]";

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addCalendarEntry({ title, date, time: time || null, notes, mode })) {
      toast("请检查事项内容和日期", "error");
      return;
    }
    setDialog(null);
    toast(`${recording ? "已补记到" : "已添加到"}${mdLabel(date)}`, "success");
  };

  return (
    <Dialog open onOpenChange={(open) => !open && setDialog(null)}>
      <DialogContent
        className="max-sm:p-5"
        onOpenAutoFocus={(event) => {
          if (window.matchMedia("(pointer: fine)").matches) {
            event.preventDefault();
            titleInput.current?.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>添加事项</DialogTitle>
          <DialogDescription>
            {recording
              ? "按所选日期存入日历和「已完成」。"
              : date > today
                ? "未来的日期只能添加待办。"
                : date && date < today
                  ? "这条待办会显示为逾期。"
                  : "将要做的事加入日历和待办。"}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="min-w-0 space-y-4 text-[13px] font-medium text-muted-foreground">
          <SegmentedControl<CalendarEntryMode>
            ariaLabel="事项类型"
            value={mode}
            onChange={setMode}
            className="grid grid-cols-2"
            options={[
              { value: "todo", label: "待办" },
              { value: "record", label: "补记", disabled: date > today },
            ]}
          />
          <label className="grid gap-1.5">
            {recording ? "做了什么" : "要做什么"}
            <input
              ref={titleInput}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={recording ? "写下做过的事" : "写下要做的事"}
              className={cn(field, "h-11")}
            />
          </label>
          <div className="grid grid-cols-[1.3fr_1fr] gap-2 max-[370px]:grid-cols-1">
            <label className="grid min-w-0 gap-1.5">
              日期
              <input
                type="date"
                required
                value={date}
                onChange={(e) => {
                  const next = e.target.value;
                  setDate(next);
                  if (next) setMode(defaultCalendarEntryMode(next, today));
                }}
                className={cn(field, "h-11 px-2 tabular-nums")}
              />
            </label>
            <label className="grid min-w-0 gap-1.5">
              时间（选填）
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={cn(field, "h-11 px-2 tabular-nums")}
              />
            </label>
          </div>
          <label className="grid gap-1.5">
            备注（选填）
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={cn(field, "resize-y py-2")}
            />
          </label>
          <DialogFooter className="flex-row justify-end">
            <Button type="button" variant="ghost" className="touch-target" onClick={() => setDialog(null)}>
              取消
            </Button>
            <Button type="submit" className="touch-target" disabled={!title.trim() || !date}>
              {recording ? "保存记录" : "添加待办"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PlannerDialogs() {
  const navigate = useNavigate();
  const dialog = usePlannerStore((s) => s.dialog);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const addList = usePlannerStore((s) => s.addList);
  const addHabit = usePlannerStore((s) => s.addHabit);
  const resetDemoData = usePlannerStore((s) => s.resetDemoData);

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
  const [resetting, setResetting] = useState(false);

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!listName.trim()) return;
    const created = addList(listName, listEmoji, listPastel);
    setListName("");
    setListEmoji("📝");
    setListPastel("ice");
    setDialog(null);
    navigate(`/tasks?view=${encodeURIComponent(`list:${created.id}`)}`);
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

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await resetDemoData();
      setDialog(null);
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      {dialog && typeof dialog === "object" && dialog.kind === "calendar-entry" && <CalendarEntryDialog initial={dialog} />}
      {dialog && typeof dialog === "object" && dialog.kind === "habit-count" && (
        <HabitCountDialog key={dialog.id + dialog.day} id={dialog.id} day={dialog.day} />
      )}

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
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDialog(null)}
              >
                取消
              </Button>
              <Button type="submit">创建清单</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Habit Dialog */}
      <Dialog open={dialog === "habit"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="grid-cols-1 p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              <span className="font-semibold">新建</span>
              <span className="font-light">习惯</span>
            </DialogTitle>
            <DialogDescription>设定每日打卡目标，记录连续坚持的天数。</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={handleCreateHabit}
            className="min-w-0 space-y-4 [&_label]:min-w-0 [&_input]:min-w-0 [&_input]:w-full"
          >
            <div className="grid grid-cols-[4rem_minmax(0,1fr)] gap-2.5 sm:grid-cols-[5rem_minmax(0,1fr)]">
              <label className="grid gap-1.5 text-[13px] font-medium text-muted-foreground">
                图标
                <input
                  maxLength={4}
                  value={habitEmoji}
                  onChange={(e) => setHabitEmoji(e.target.value)}
                  className="h-11 rounded-[8px] border border-border bg-background px-3 text-center text-[16px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]"
                />
              </label>
              <label className="grid gap-1.5 text-[13px] font-medium text-muted-foreground">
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
            <fieldset className="min-w-0 space-y-2">
              <legend className="text-[13px] font-medium text-muted-foreground">
                卡片底色
              </legend>
              <div className="flex flex-wrap gap-2">
                {PASTEL_ORDER.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={habitPastel === p}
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
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDialog(null)}
              >
                取消
              </Button>
              <Button type="submit">添加习惯</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Reset Planner Demo Dialog */}
      <Dialog
        open={dialog === "confirm-reset"}
        onOpenChange={(o) => !o && !resetting && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>恢复日程示例数据？</DialogTitle>
            <DialogDescription>
              仅重置当前账号的清单、任务与习惯记录为示例数据，不会影响私房菜谱、聚餐与冰箱库存。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={resetting}
              onClick={() => setDialog(null)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={resetting}
              onClick={handleResetDemo}
            >
              {resetting ? "恢复中..." : "恢复日程示例数据"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
