import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ALL_DAY_NOTICE_TIME, mdLabel, noticeAt, suggestNoticeTime, todayISO } from "@/lib/dates";
import { enablePlannerNotices } from "@/adapters/plannerNotices";
import { useNoticeStatus } from "@/components/planner/PlannerNotices";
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
import { HabitDialog } from "@/components/planner/HabitDialog";
import { HabitCountDialog } from "@/components/planner/HabitCountDialog";

function CalendarEntryDialog({ initial }: { initial: CalendarEntryDialogState }) {
  const setDialog = usePlannerStore((s) => s.setDialog);
  const addCalendarEntry = usePlannerStore((s) => s.addCalendarEntry);
  const today = todayISO();
  const [date, setDate] = useState(initial.date);
  const [chosenTime, setTime] = useState(initial.time);
  const [selectedMode, setMode] = useState(initial.mode);
  const mode = selectedMode ?? defaultCalendarEntryMode(date || today, today);
  const isEvent = mode === "event";
  const noticeStatus = useNoticeStatus();
  const pastDay = date && date < today;
  const time = chosenTime ?? (isEvent && !pastDay ? suggestNoticeTime(date) : "");
  const past = date && noticeAt(date, time) <= Date.now();
  const [title, setTitle] = useState(initial.quick?.title ?? "");
  const [notes, setNotes] = useState("");
  const titleInput = useRef<HTMLInputElement>(null);
  const field = "min-w-0 w-full rounded-[6px] border border-border bg-background px-3 text-[15px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]";

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addCalendarEntry({ title, date, time: time || null, notes, mode, quick: initial.quick })) {
      toast("请检查事项内容和日期", "error");
      return;
    }
    if (isEvent && noticeAt(date, time) > Date.now()) void enablePlannerNotices();
    initial.onAdded?.();
    setDialog(null);
    toast(`${isEvent ? "事件" : "待办"}已添加到${mdLabel(date)}`, "success");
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
            {isEvent
              ? past ? "记录已经发生的事，无需勾选完成。" : "开始时提醒一次，无需勾选完成。"
              : pastDay ? "这条待办会显示为逾期。" : "将要做的事加入日历和待办。"}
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
              { value: "event", label: "事件" },
            ]}
          />
          <label className="grid gap-1.5">
            {isEvent ? "事件名称" : "要做什么"}
            <input
              ref={titleInput}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isEvent ? pastDay ? "写下发生的事" : "例如，航班起飞" : "写下要做的事"}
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
                onChange={(e) => setDate(e.target.value)}
                className={cn(field, "h-11 px-2 tabular-nums")}
              />
            </label>
            <label className="grid min-w-0 gap-1.5">
              {isEvent && !pastDay ? "提醒时间" : "时间（选填）"}
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={cn(field, "h-11 px-2 tabular-nums")}
              />
            </label>
          </div>
          {isEvent && date && !pastDay && (
            <p className="text-[12.5px] leading-relaxed" role="status">
              {!time && `全天事件默认在 ${ALL_DAY_NOTICE_TIME} 提醒。`}
              {past ? "时间已过，只保留日历记录，不会补发提醒。"
                : noticeStatus === "web" ? "网页版仅在页面打开时显示提醒。"
                : noticeStatus === "disabled" ? "保存时请允许 Theo 发送系统通知。" : "将在本机显示系统通知。"}
            </p>
          )}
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
              {isEvent ? "添加事件" : "添加待办"}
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
  const editId = dialog && typeof dialog === "object" && dialog.kind === "habit-edit" ? dialog.id : null;
  const editingHabit = usePlannerStore((s) => s.habitOf(editId));
  React.useEffect(() => {
    if (editId && !editingHabit) setDialog(null);
  }, [editId, editingHabit, setDialog]);
  const resetDemoData = usePlannerStore((s) => s.resetDemoData);

  // New List state
  const [listName, setListName] = useState("");
  const [listEmoji, setListEmoji] = useState("📝");
  const [listPastel, setListPastel] = useState<PastelKey>("ice");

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

      {dialog === "habit" && <HabitDialog />}
      {editingHabit && <HabitDialog key={editingHabit.id} habit={editingHabit} />}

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
