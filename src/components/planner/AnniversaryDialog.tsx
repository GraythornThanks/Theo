import { useEffect, useState, type FormEvent } from "react";
import { Cake, CalendarDays, Heart, Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { enablePlannerNotices } from "@/adapters/plannerNotices";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { SegmentedControl } from "@/components/ui/segmented";
import {
  annualReminderDays, anniversaryLabel, anniversaryMilestone, lunarParts, nextAnniversary,
} from "@/lib/anniversaries";
import { ALL_DAY_NOTICE_TIME, diffDays, isValidDay, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { usePlannerStore, type PlannerDialogKey } from "@/stores/plannerStore";
import { toast } from "@/stores/toastStore";
import { REMINDER_DAYS, type AnniversaryCalendar, type AnniversaryKind, type Task } from "@/types/planner";
import { AnniversaryIcon, anniversaryPastel } from "./AnniversaryIcon";
import { LunarDateInput } from "./LunarDateInput";

type Options = Extract<PlannerDialogKey, { kind: "anniversaries" }>;
type Filter = "all" | AnniversaryKind;
const field = "h-11 w-full min-w-0 rounded-[6px] border border-border bg-background px-2.5 text-[15px] text-foreground focus:outline-none focus:border-[var(--ic-ink)]";
const kinds = [
  { value: "birthday", label: "生日", icon: <Cake className="size-4" /> },
  { value: "anniversary", label: "纪念日", icon: <Heart className="size-4" /> },
] as const;

function countdown(days: number) {
  return days === 0 ? "今天" : days === 1 ? "明天" : `还有 ${days} 天`;
}

export function AnniversaryDialog({ initial }: { initial: Options }) {
  const tasks = usePlannerStore((s) => s.tasks);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const setUI = usePlannerStore((s) => s.setUI);
  const navigate = useNavigate();
  const [editId, setEditId] = useState(initial.editId ?? null);
  const [creating, setCreating] = useState<AnniversaryKind | null>(initial.draft ? "anniversary" : null);
  const [filter, setFilter] = useState<Filter>("all");
  // A modal blocks pointer and keyboard access to the global undo toast.
  const [feedback, setFeedback] = useState<{ message: string; undo?: () => void } | null>(null);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 5000);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  const close = () => setDialog(null);
  const today = todayISO();
  const editing = tasks.find((t) => t.id === editId && t.anniversary);
  const records = tasks.filter((t) => t.kind === "event" && t.anniversary && t.date &&
    (filter === "all" || (t.anniversaryKind ?? "anniversary") === filter)).map((task) => ({
    task, next: nextAnniversary(task.date!, task.anniversary!, today),
    lunarDate: task.anniversary === "lunar" ? lunarParts(task.date!) : null,
  })).sort((a, b) => (a.next?.date ?? "9999-12-31").localeCompare(b.next?.date ?? "9999-12-31"));
  const goTo = (date: string) => {
    setUI({ calDate: date, calView: "month", sel: null });
    close();
    navigate("/calendar?view=month");
  };

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="grid-cols-1 p-4 sm:p-6 max-sm:max-h-[calc(100dvh-32px)]">
        {creating || editing ? (
          <AnniversaryForm key={editId} original={editing} initial={initial} kind={creating ?? editing?.anniversaryKind ?? "anniversary"}
            onBack={(savedKind, undo) => {
              if (initial.editId || initial.draft) return close();
              if (savedKind && filter !== "all") setFilter(savedKind);
              setFeedback(savedKind && (!editing || undo) ? {
                message: editing ? `${anniversaryLabel(savedKind)}已更新` : `已添加${anniversaryLabel(savedKind)}`,
                undo: undo && (() => {
                  if (undo()) setFilter(filter);
                  setFeedback(null);
                }),
              } : null);
              setCreating(null);
              setEditId(null);
            }} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>生日与纪念日</DialogTitle>
              <DialogDescription role="status" className="flex items-center gap-2">
                {feedback?.message ?? "按下次日期排序，点名称查看日历。"}
                {feedback?.undo && <Button type="button" size="xs" variant="secondary" className="touch-target"
                  onClick={feedback.undo}>撤销</Button>}
              </DialogDescription>
            </DialogHeader>
            <SegmentedControl<Filter> ariaLabel="筛选类型" value={filter} onChange={setFilter}
              className="grid grid-cols-3" options={[{ value: "all", label: "全部" }, ...kinds]} />
            {records.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-lg bg-muted py-7 text-sm text-muted-foreground">
                <AnniversaryIcon kind={filter === "all" ? null : filter} className="size-7" />
                {filter === "all" ? "记下生日、相识或其他重要的日子" : `还没有记录${anniversaryLabel(filter)}`}
              </div>
            ) : (
              <ul className="max-h-[50dvh] divide-y divide-border overflow-y-auto overscroll-contain">
                {records.map(({ task, next, lunarDate }) => (
                  <li key={task.id} className="flex items-center gap-2 py-3">
                    <button type="button" onClick={() => goTo(next?.date ?? task.date!)}
                      aria-label={`在日历查看${task.title}`}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-left hover:bg-muted cursor-pointer">
                      <span className={cn("grid size-9 shrink-0 place-items-center rounded-md max-[380px]:size-7",
                        anniversaryPastel(task.anniversaryKind))}>
                        <AnniversaryIcon kind={task.anniversaryKind} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{task.title}</span>
                        <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground tabular-nums">
                          <span>{next?.date ?? "超出日期范围"}</span>
                          {lunarDate && <span>农历{lunarDate.monthCn}{lunarDate.dayCn}</span>}
                        </span>
                      </span>
                      {next && <span className="shrink-0 text-right text-[13px] font-semibold tabular-nums">
                        {countdown(diffDays(next.date, today))}
                        <span className="block text-xs font-normal text-muted-foreground">
                          {task.anniversaryKind === "birthday" && next.years > 0 && "满 "}
                          {anniversaryMilestone(task.anniversaryKind, next.years)}
                        </span>
                      </span>}
                    </button>
                    <Button type="button" size="icon-sm" variant="ghost" className="touch-target shrink-0"
                      aria-label={`编辑${anniversaryLabel(task.anniversaryKind)}：${task.title}`}
                      title={`编辑${anniversaryLabel(task.anniversaryKind)}`} onClick={() => setEditId(task.id)}>
                      <Pencil className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-2 gap-2">
              {kinds.map(({ value, icon, label }) => (
                <Button key={value} type="button" className="touch-target px-2" onClick={() => setCreating(value)}>
                  {icon}新建{label}
                </Button>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AnniversaryForm({ original, initial, kind, onBack }: {
  original?: Task;
  initial: Options;
  kind: AnniversaryKind;
  onBack: (savedKind?: AnniversaryKind, undo?: () => boolean) => void;
}) {
  const createTask = usePlannerStore((s) => s.createTask);
  const updateTask = usePlannerStore((s) => s.updateTask);
  const deleteTask = usePlannerStore((s) => s.deleteTask);
  const setDialog = usePlannerStore((s) => s.setDialog);
  const [type, setType] = useState(kind);
  const [title, setTitle] = useState(original?.title ?? initial.draft?.title ?? "");
  const [date, setDate] = useState(original?.date ?? initial.date);
  const [basis, setBasis] = useState<AnniversaryCalendar>(original?.anniversary ?? "solar");
  const [time, setTime] = useState(original?.time ?? initial.draft?.time ?? ALL_DAY_NOTICE_TIME);
  const [days, setDays] = useState(() => annualReminderDays(original ?? { time: initial.draft?.time ?? null }));
  const [notes, setNotes] = useState(original?.notes ?? initial.draft?.notes ?? "");
  const today = todayISO();
  const birthday = type === "birthday";
  const label = anniversaryLabel(type);
  const dateLabel = birthday ? "出生日期" : "起始日期";
  const valid = isValidDay(date);
  const next = nextAnniversary(date, basis, today);
  const elapsed = valid ? diffDays(today, date) : 0;
  const lu = basis === "lunar" ? lunarParts(date) : null;
  const milestone = next && anniversaryMilestone(type, next.years);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !next) return;
    const values = {
      title: title.trim(), date, anniversary: basis, anniversaryKind: type, notes: notes.trim(),
      time: days.length ? time : null, reminderDays: days,
    };
    let undo;
    if (original) {
      undo = updateTask(original.id, values, { withUndo: true, toastMsg: initial.editId ? `${label}已更新` : undefined });
    } else {
      createTask({ ...values, kind: "event" });
      if (initial.draft) toast(`已添加${label}`, "success");
    }
    if (values.time) void enablePlannerNotices();
    onBack(type, undo);
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>{original ? "编辑" : "新建"}{label}</DialogTitle>
        <DialogDescription className="max-sm:sr-only">
          {birthday ? "每年在日历上显示生日当天的年龄。" : "每年在日历上显示纪念日和周年数。"}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={save} className="min-w-0 space-y-3 text-[13px] font-medium text-muted-foreground">
        <SegmentedControl<AnniversaryKind> ariaLabel="类型" value={type} onChange={setType}
          className="grid grid-cols-2" options={[...kinds]} />
        <label className="grid gap-1.5">{birthday ? "姓名或称呼" : "纪念日名称"}
          <input required className={field} value={title} placeholder={birthday ? "例如，妈妈" : "例如，结婚纪念日"}
            onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span>{dateLabel}</span>
            <SegmentedControl<AnniversaryCalendar> ariaLabel="每年重复方式" value={basis} size="sm"
              onChange={(calendar) => {
                if (calendar === "lunar" && !date) setDate(initial.date || today);
                setBasis(calendar);
              }}
              options={[{ value: "solar", label: "每年公历" }, { value: "lunar", label: "每年农历" }]} />
          </div>
          {lu ? <LunarDateInput value={lu} onChange={setDate} className={field} /> : (
            <input type="date" aria-label={`${dateLabel}（公历）`} required className={field}
              value={date} onChange={(e) => setDate(e.target.value)} />
          )}
        </div>
        <div className="space-y-1 rounded-lg bg-muted p-3 tabular-nums" aria-live="polite">
          {next ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-foreground">
                <CalendarDays className="size-4 text-primary" />
                <span>{next.date}{milestone && ` · ${birthday && next.years ? "满 " : ""}${milestone}`}</span>
                <span className="ml-auto">{countdown(diffDays(next.date, today))}</span>
              </div>
              {lu && <p className="flex flex-wrap gap-x-2">
                <span>每年农历{lu.monthCn}{lu.dayCn}</span>
                <span>公历 {date}</span>
              </p>}
              {lu?.isLeap && <p>没有对应闰月时按普通月计算</p>}
              {lu?.lDay === 30 && <p>遇到小月按廿九计算</p>}
              {basis === "solar" && date.endsWith("-02-29") && <p>平年按 2 月 28 日计算</p>}
              {elapsed >= 0 && !birthday && <p>已过去 {elapsed} 天</p>}
            </>
          ) : <p className="text-destructive">{valid && basis === "lunar" ? "农历日期对应的公历年份需在 1901 至 2100 年" : `请选择有效的${dateLabel}`}</p>}
        </div>
        <div className="space-y-1.5">
          <label className="flex items-center justify-between gap-1">提醒（可多选）
            <input type="time" className={cn(field, "w-32")} required={days.length > 0} value={days.length ? time : ""}
              aria-label={days.length === 1 && days[0] === 0 ? "当天提醒时间" : "提醒时间"}
              onChange={(e) => {
                if (!e.target.value) return setDays([]);
                setTime(e.target.value);
                if (!days.length) setDays([0]);
              }} />
          </label>
          <div role="group" aria-label="提醒日期" className="grid grid-cols-3 gap-1.5">
            {REMINDER_DAYS.map((day) => (
              <Button key={day} type="button" size="sm" variant="outline" aria-pressed={days.includes(day)}
                className={cn("touch-target px-1", days.includes(day) ? "ic-selected bg-pastel-mint" : "font-medium text-muted-foreground")}
                onClick={() => setDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b))}>
                {day ? `提前 ${day} 天` : "当天"}
              </Button>
            ))}
          </div>
        </div>
        <label className="grid gap-1.5">备注（选填）
          <textarea rows={2} className={cn(field, "h-auto py-2")} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <DialogFooter className="flex-row items-center justify-end">
          {original && <Button type="button" size="icon" variant="ghost" className="touch-target mr-auto text-destructive"
            aria-label={`删除${anniversaryLabel(kind)}`} title={`删除${anniversaryLabel(kind)}`}
            onClick={() => { deleteTask(original.id); setDialog(null); }}>
            <Trash2 className="size-4" />
          </Button>}
          <Button type="button" variant="ghost" className="touch-target" onClick={() => onBack()}>取消</Button>
          <Button type="submit" className="touch-target" disabled={!title.trim() || !next}>{original ? "保存" : `添加${label}`}</Button>
        </DialogFooter>
      </form>
    </>
  );
}
