import { useState } from "react";
import { Palette } from "lucide-react";
import { HexColorPicker } from "react-colorful";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverTrigger } from "@/components/ui/popover";
import { habitColorStyle, isHexColor } from "@/lib/habitColor";
import { PASTEL_LABELS, PASTEL_ORDER, type HabitColor } from "@/types/planner";
import { HabitChoice, HabitInput, HabitPickerContent } from "./HabitControls";

export function HabitColorPicker({ value, emoji, onChange }: {
  value: HabitColor;
  emoji: string;
  onChange: (color: HabitColor) => void;
}) {
  const custom = isHexColor(value);
  const [open, setOpen] = useState(false);
  const [lastColor, setLastColor] = useState(custom ? value : "#82d8c9");
  const [draft, setDraft] = useState<string>(lastColor);
  const hex = draft.startsWith("#") ? draft : "#" + draft;
  const valid = isHexColor(hex);
  const apply = () => {
    if (!valid) return;
    setLastColor(hex);
    onChange(hex);
    setOpen(false);
  };

  return (
    <fieldset className="min-w-0 space-y-1.5">
      <legend>卡片底色</legend>
      <Popover open={open} onOpenChange={(next) => {
        if (next) setDraft(custom ? value : lastColor);
        setOpen(next);
      }}>
        <PopoverAnchor asChild>
          <div className="grid grid-cols-3 gap-1.5">
            {PASTEL_ORDER.map((p) => (
              <HabitChoice key={p} aria-pressed={value === p} onClick={() => onChange(p)} className={`pastel-${p}`}>
                {PASTEL_LABELS[p]}
              </HabitChoice>
            ))}
            <PopoverTrigger asChild>
              <HabitChoice aria-pressed={custom} aria-label="自定义底色" className="aria-pressed:bg-card">
                {custom
                  ? <span aria-hidden="true" className="size-4 rounded-sm border" style={habitColorStyle(value)} />
                  : <Palette className="size-4" />}
                自定义
              </HabitChoice>
            </PopoverTrigger>
          </div>
        </PopoverAnchor>
        <HabitPickerContent side="top" aria-label="自定义底色">
          <HexColorPicker color={valid ? hex : lastColor} onChange={setDraft}
            aria-label="调色盘" className="habit-palette" />
          <div className="flex items-center gap-2">
            <span aria-label="图标预览" role="img" style={habitColorStyle(valid ? hex : lastColor)}
              className="ic-icon-tile grid size-10 shrink-0 place-items-center text-xl pointer-coarse:size-12">
              {emoji.trim() || "✨"}
            </span>
            <HabitInput aria-label="十六进制色值" value={draft} aria-invalid={!valid} autoComplete="off"
              spellCheck={false} placeholder="#RRGGBB" onChange={(e) => setDraft(e.target.value.trim())}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  apply();
                }
              }}
              className="flex-1 font-mono uppercase" />
            <Button type="button" variant="secondary" className="pointer-coarse:h-12" disabled={!valid} onClick={apply}>使用</Button>
          </div>
          {!valid && <p role="alert" className="text-xs text-destructive">请输入 6 位十六进制色值，例如 #82D8C9。</p>}
        </HabitPickerContent>
      </Popover>
    </fieldset>
  );
}
