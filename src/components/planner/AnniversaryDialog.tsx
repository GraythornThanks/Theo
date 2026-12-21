import { useState, type FormEvent } from "react";
import { CalendarDays, Heart, Pencil, Plus, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { enablePlannerNotices } from "@/adapters/plannerNotices";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { SegmentedControl } from "@/components/ui/segmented";
import { nextAnniversary } from "@/lib/anniversaries";
import { diffDays, isValidDay, lunar, parseISO, todayISO } from "@/lib/dates";
import { usePlannerStore, type PlannerDialogKey } from "@/stores/plannerStore";
import { toast } from "@/stores/toastStore";
import type { AnniversaryCalendar, Task } from "@/types/planner";

type Options = Extract<PlannerDialogKey, { kind: "anniversaries" }>;
const field = "h-11 w-full min-w-0 rounded-[6px] border border-border bg-background px-2.5 text-[15px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]";

function countdown(days: number) {
  return days === 0 ? "今天" : days === 1 ? "明天" : `还有 ${days} 天`;
}

export function AnniversaryDialog({ initial }: { initial: Options }) {
  const tasks = usePlannerStore((s) => s.tasks);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const setUI = usePlannerStore((s) => s.setUI);
  const navigate = useNavigate();
  const [editId, setEditId] = useState(initial.editId ?? null);
  const [creating, setCreating] = useState(Boolean(initial.draft));
  const close = () => setDialog(null);
  const today = todayISO();
  const records = tasks.filter((t) => t.kind === "event" && t.anniversary && t.date).map((task) => ({
    task, next: nextAnniversary(task.date!, task.anniversary!, today),
    lunarDate: task.anniversary === "lunar" ? lunar(parseISO(task.date!)) : null,
  })).sort((a, b) => (a.next?.date ?? "9999-12-31").localeCompare(b.next?.date ?? "9999-12-31"));
  const editing = records.find(({ task }) => task.id === editId)?.task;
  const goTo = (date: string) => {
    setUI({ calDate: date, calView: "month", sel: null });
    close();
    navigate("/calendar?view=month");
  };

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="grid-cols-1 p-4 sm:p-6 max-sm:max-h-[calc(100dvh-32px)]">
        {creating || editing ? (
          <AnniversaryForm key={editId} original={editing} initial={initial}
            onBack={() => {
              if (initial.editId || initial.draft) close();
              else { setCreating(false); setEditId(null); }
            }} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>纪念日</DialogTitle>
              <DialogDescription>按下次日期排序，日期以公历显示。</DialogDescription>
            </DialogHeader>
            {records.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-lg bg-muted py-7 text-sm text-muted-foreground">
                <Heart className="size-7 text-[var(--pri-3)]" />
                记下生日、相识或其他重要的日子
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {records.map(({ task, next, lunarDate }) => (
                  <li key={task.id} className="flex items-center gap-2 py-3">
                    <button type="button" onClick={() => goTo(next?.date ?? task.date!)}
                      aria-label={`在日历查看${task.title}`}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-left hover:bg-muted cursor-pointer">
                      <span className="hidden size-9 shrink-0 place-items-center rounded-md bg-[var(--pastel-blush)] min-[380px]:grid">
                        <Heart className="size-4 text-[var(--pri-3)]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{task.title}</span>
                        <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground tabular-nums">
                          <span>{next?.date ?? "超出日期范围"}</span>
                          {lunarDate && <span>农历{lunarDate.month}{lunarDate.day}</span>}
                        </span>
                      </span>
                      {next && <span className="shrink-0 text-right text-[13px] font-semibold tabular-nums">
                        {countdown(diffDays(next.date, today))}
                        {next.years > 0 && <span className="block text-xs font-normal text-muted-foreground">{next.years} 周年</span>}
                      </span>}
                    </button>
                    <Button type="button" size="icon-sm" variant="ghost" className="touch-target shrink-0"
                      aria-label={`编辑纪念日：${task.title}`} title="编辑纪念日" onClick={() => setEditId(task.id)}>
                      <Pencil className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Button type="button" className="touch-target" onClick={() => setCreating(true)}>
              <Plus className="size-4" />新建纪念日
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AnniversaryForm({ original, initial, onBack }: {
  original?: Task;
  initial: Options;
  onBack: () => void;
}) {
  const createTask = usePlannerStore((s) => s.createTask);
  const updateTask = usePlannerStore((s) => s.updateTask);
  const deleteTask = usePlannerStore((s) => s.deleteTask);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const [title, setTitle] = useState(original?.title ?? initial.draft?.title ?? "");
  const [date, setDate] = useState(original?.date ?? initial.date);
  const [basis, setBasis] = useState<AnniversaryCalendar>(original?.anniversary ?? "solar");
  const [time, setTime] = useState(original?.time ?? initial.draft?.time ?? "");
  const [notes, setNotes] = useState(original?.notes ?? initial.draft?.notes ?? "");
  const today = todayISO();
  const valid = isValidDay(date);
  const next = nextAnniversary(date, basis, today);
  const elapsed = valid ? diffDays(today, date) : 0;
  const lu = valid && basis === "lunar" ? lunar(parseISO(date)) : null;
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !next) return;
    const values = { title: title.trim(), date, anniversary: basis, time: time || null, notes: notes.trim() };
    if (original) updateTask(original.id, values, { withUndo: true, toastMsg: "纪念日已更新" });
    else {
      createTask({ ...values, kind: "event" });
      toast("已添加纪念日", "success");
    }
    if (time) void enablePlannerNotices();
    onBack();
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>{original ? "编辑纪念日" : "新建纪念日"}</DialogTitle>
        <DialogDescription>选择最初的公历日期，按公历或农历每年纪念。</DialogDescription>
      </DialogHeader>
      <form onSubmit={save} className="min-w-0 space-y-3 text-[13px] font-medium text-muted-foreground">
        <label className="grid gap-1.5">纪念日名称
          <input required className={field} value={title} placeholder="例如，结婚纪念日" onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2 max-[380px]:grid-cols-1">
          <label className="grid min-w-0 gap-1.5">起始日期（公历）
            <input type="date" required className={field} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="grid min-w-0 gap-1.5">当天提醒（选填）
            <input type="time" className={field} value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <SegmentedControl<AnniversaryCalendar> ariaLabel="每年重复方式" value={basis} onChange={setBasis}
          className="grid grid-cols-2" options={[{ value: "solar", label: "每年公历" }, { value: "lunar", label: "每年农历" }]} />
        <div className="space-y-1 rounded-lg bg-muted p-3 tabular-nums" aria-live="polite">
          {next ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-foreground">
                <CalendarDays className="size-4 text-primary" />
                {next.date}{next.years > 0 && ` · ${next.years} 周年`}
                <span className="ml-auto">{countdown(diffDays(next.date, today))}</span>
              </div>
              {elapsed >= 0 && <p>已过去 {elapsed} 天</p>}
              {lu && <p>每年农历{lu.month}{lu.day}{lu.month.startsWith("闰") && "，无对应闰月时按普通月"}{lu.day === "三十" && "，小月取廿九"}</p>}
              {basis === "solar" && date.endsWith("-02-29") && <p>平年在 2 月 28 日纪念</p>}
            </>
          ) : <p className="text-destructive">{valid && basis === "lunar" ? "农历纪念日支持 1901 至 2100 年" : "请选择有效的起始日期"}</p>}
        </div>
        <label className="grid gap-1.5">备注（选填）
          <textarea rows={2} className={field + " h-auto py-2"} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <DialogFooter className="flex-row items-center justify-end">
          {original && <Button type="button" size="icon" variant="ghost" className="touch-target mr-auto text-destructive"
            aria-label="删除纪念日" title="删除纪念日" onClick={() => { deleteTask(original.id); setDialog(null); }}>
            <Trash2 className="size-4" />
          </Button>}
          <Button type="button" variant="ghost" className="touch-target" onClick={onBack}>取消</Button>
          <Button type="submit" className="touch-target" disabled={!title.trim() || !next}>{original ? "保存" : "添加纪念日"}</Button>
        </DialogFooter>
      </form>
    </>
  );
}
