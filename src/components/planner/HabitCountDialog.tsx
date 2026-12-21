import { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { mdLabel } from "@/lib/dates";
import { usePlannerStore } from "@/stores/plannerStore";
import { toast } from "@/stores/toastStore";
import { MAX_HABIT_COUNT } from "@/types/planner";
import { HabitInput } from "./HabitControls";

export function HabitCountDialog({ id, day }: { id: string; day: string }) {
  const habit = usePlannerStore((s) => s.habitOf(id));
  const setDialog = usePlannerStore((s) => s.setDialog);
  const setHabitCount = usePlannerStore((s) => s.setHabitCount);
  const current = habit?.log[day] ?? 0;
  const [original] = useState(current);
  const [value, setValue] = useState(String(original));
  const count = Number(value);
  const valid = /^\d+$/.test(value) && count <= MAX_HABIT_COUNT;
  const stale = current !== original;
  const close = () => setDialog(null);
  useEffect(() => {
    if (!habit) setDialog(null);
  }, [habit, setDialog]);
  if (!habit) return null;
  const unit = habit.unit || "次";
  const beforeFill = habit.beforeFill?.[day];
  const canSave = valid && !stale && count !== original;

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-w-sm grid-cols-1 max-sm:p-5">
        <DialogHeader>
          <DialogTitle>修改打卡次数</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {habit.name} · {day.slice(0, 4)}年{mdLabel(day)} · 目标 {habit.target} {unit}
          </DialogDescription>
        </DialogHeader>
        <form className="min-w-0 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (!canSave || !setHabitCount(id, day, count, original)) return;
          close();
          toast({
            message: `${mdLabel(day)}已记录 ${count} ${unit}`,
            onUndo: () => {
              if (!setHabitCount(id, day, original, count)) toast("打卡记录已变化，无法撤销", "error");
            },
          });
        }}>
          <div className="flex items-center justify-center gap-4">
            <Button type="button" variant="outline" size="icon" className="size-11 pointer-coarse:size-12"
              aria-label="减一次" disabled={!valid || count === 0} onClick={() => setValue(String(count - 1))}>
              <Minus className="size-4" />
            </Button>
            <HabitInput aria-label="实际次数" inputMode="numeric" value={value} aria-invalid={!valid}
              onFocus={(e) => e.target.select()} onChange={(e) => setValue(e.target.value)}
              className="h-11 flex-1 px-1 text-center text-xl pointer-coarse:text-xl font-semibold tabular-nums" />
            <Button type="button" variant="outline" size="icon" className="size-11 pointer-coarse:size-12"
              aria-label="加一次" disabled={!valid || count >= MAX_HABIT_COUNT} onClick={() => setValue(String(count + 1))}>
              <Plus className="size-4" />
            </Button>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <Button type="button" size="sm" variant="ghost" className="touch-target text-destructive"
              onClick={() => setValue("0")}>清零</Button>
            {beforeFill != null && (
              <Button type="button" size="sm" variant="ghost" className="touch-target max-w-full truncate px-1"
                onClick={() => setValue(String(beforeFill))}>恢复到 {beforeFill} {unit}</Button>
            )}
            <Button type="button" size="sm" variant="outline" className="touch-target"
              onClick={() => setValue(String(habit.target))}>设为目标</Button>
          </div>
          {stale ? <p role="alert" className="text-sm text-destructive">次数已更新为 {current}，请关闭后重新修改。</p>
            : !valid && <p role="alert" className="text-sm text-destructive">
              {count > MAX_HABIT_COUNT ? "次数超出上限，请检查输入。" : "请输入 0 或正整数。"}
            </p>}
          <DialogFooter className="flex-row justify-end">
            <Button type="button" variant="ghost" className="touch-target" onClick={close}>取消</Button>
            <Button type="submit" className="touch-target" disabled={!canSave}>保存</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
