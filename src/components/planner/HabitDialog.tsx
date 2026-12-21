import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { habitColorStyle } from "@/lib/habitColor";
import { usePlannerStore } from "@/stores/plannerStore";
import type { Habit, HabitColor } from "@/types/planner";
import { HabitColorPicker } from "./HabitColorPicker";
import { HabitInput } from "./HabitControls";
import { HabitEmojiPicker } from "./HabitEmojiPicker";

export function HabitDialog({ habit }: { habit?: Habit }) {
  const addHabit = usePlannerStore((s) => s.addHabit);
  const updateHabit = usePlannerStore((s) => s.updateHabit);
  const setDialog = usePlannerStore((s) => s.setDialog);
  // The baseline must stay fixed if a sync arrives while the form is open.
  const [original] = useState(habit);
  const [habitName, setHabitName] = useState(original?.name ?? "");
  const [habitEmoji, setHabitEmoji] = useState(original?.emoji ?? "✨");
  const [habitTarget, setHabitTarget] = useState(String(original?.target ?? 1));
  const [habitUnit, setHabitUnit] = useState(original?.unit ?? "");
  const [habitNote, setHabitNote] = useState(original?.note ?? "");
  const [habitPastel, setHabitPastel] = useState<HabitColor>(original?.pastel ?? "mint");
  const target = Number(habitTarget);
  const targetChanged = original && target !== original.target;
  const validTarget = Number.isInteger(target) && target >= 1 && (target <= 20 || target === original?.target);

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!habitName.trim() || !validTarget) return;
    const values = {
      name: habitName.trim(), emoji: habitEmoji.trim() || "✨", pastel: habitPastel,
      target, unit: habitUnit.trim(), note: habitNote.trim(),
    };
    if (original) {
      if (!updateHabit(original, values)) return;
    } else {
      addHabit(values);
    }
    setDialog(null);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && setDialog(null)}>
      <DialogContent className="grid-cols-1 p-4 sm:p-6 max-sm:max-h-[calc(100dvh-32px)] max-[360px]:w-[calc(100vw-16px)] max-[360px]:p-3">
        <DialogHeader>
          <DialogTitle>
            <span className="font-semibold">{original ? "编辑" : "新建"}</span>
            <span className="font-light">习惯</span>
          </DialogTitle>
          <DialogDescription>
            {original
              ? targetChanged ? "保留实际次数，按新目标重新统计达标天数和连续天数。" : "修改后会保留已有打卡记录。"
              : "设定每日目标，记录连续坚持的天数。"}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="min-w-0 space-y-3 sm:space-y-4 text-[13px] font-medium text-muted-foreground">
          <div className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 gap-y-2">
            <label className="grid gap-1.5">
              图标
              <HabitInput
                maxLength={4}
                style={habitColorStyle(habitPastel)}
                value={habitEmoji}
                onChange={(e) => setHabitEmoji(e.target.value)}
                className="px-1 text-center text-xl pointer-coarse:text-xl focus:shadow-[inset_0_0_0_1.5px_var(--ic-ink)]"
              />
            </label>
            <label className="grid min-w-0 gap-1.5">
              名称
              <HabitInput
                required
                maxLength={16}
                autoFocus={!original}
                value={habitName}
                onChange={(e) => setHabitName(e.target.value)}
                placeholder="例如：拉伸 10 分钟"
              />
            </label>
            <div className="col-span-2 min-w-0">
              <HabitEmojiPicker name={habitName} value={habitEmoji} onChange={setHabitEmoji} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid min-w-0 gap-1.5">
              每天目标
              <HabitInput
                type="number"
                required
                min={1}
                max={targetChanged || !original ? 20 : Math.max(20, original.target)}
                value={habitTarget}
                onChange={(e) => setHabitTarget(e.target.value)}
                className="tabular-nums"
              />
            </label>
            <label className="grid min-w-0 gap-1.5">
              单位（可选）
              <HabitInput
                maxLength={4}
                value={habitUnit}
                onChange={(e) => setHabitUnit(e.target.value)}
                placeholder="次 / 杯"
              />
            </label>
          </div>
          <label className="grid gap-1.5">
            提醒自己的一句话
            <HabitInput
              maxLength={40}
              value={habitNote}
              onChange={(e) => setHabitNote(e.target.value)}
              placeholder="例如：洗完澡就做"
            />
          </label>
          <HabitColorPicker value={habitPastel} emoji={habitEmoji} onChange={setHabitPastel} />
          <DialogFooter className="flex-row justify-end max-sm:pt-1">
            <Button
              type="button"
              variant="ghost"
              className="touch-target"
              onClick={() => setDialog(null)}
            >
              取消
            </Button>
            <Button type="submit" className="touch-target" disabled={!habitName.trim() || !validTarget}>
              {original ? "保存修改" : "添加习惯"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
