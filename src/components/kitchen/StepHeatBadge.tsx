import React from "react";
import { Flame, Power } from "lucide-react";
import { cn } from "@/lib/utils";

interface StepHeatBadgeProps {
  heat?: string;
  inline?: boolean;
  className?: string;
}

/**
 * Thermal fire-intensity badge (6px radius, zero pill radius per DESIGN.md v2.0).
 * 大火 = solid Chili + 3 flames; 中火 = Chili tint + 2 flames; 小火 = Cream/Amber + 1 flame; 关火 = muted + Power.
 */
export function StepHeatBadge({ heat, inline = false, className }: StepHeatBadgeProps) {
  const value = (heat || "").trim();
  if (!value) return null;

  const isOff = value === "关火";
  const isHigh = value === "大火" || value.startsWith("大火转");
  const isLow = value === "小火" || value === "中小火";

  const toneClass = isOff
    ? "bg-muted text-muted-foreground border-border"
    : isHigh
      ? "bg-[#C4483E] text-white border-[#C4483E]"
      : isLow
        ? "bg-[var(--pastel-cream)] text-[#9B6211] dark:text-[#F4C46A] border-[#C98223]/35"
        : "bg-[var(--pastel-blush)] text-[#B83B32] dark:text-[#F89C94] border-[#C4483E]/35";

  const flames = isOff ? 0 : isHigh ? 3 : isLow ? 1 : 2;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 pl-1.5 pr-2 py-0.5 rounded-[6px] border text-[12px] font-semibold whitespace-nowrap align-[0.06em] leading-none",
        toneClass,
        inline && "mr-1.5",
        className,
      )}
    >
      {isOff ? (
        <Power className="w-3 h-3 shrink-0" aria-hidden="true" />
      ) : (
        <span className="inline-flex -space-x-1" aria-hidden="true">
          {Array.from({ length: flames }, (_, i) => (
            <Flame key={i} className="w-3 h-3 shrink-0 fill-current" />
          ))}
        </span>
      )}
      <span>{value}</span>
    </span>
  );
}

export default StepHeatBadge;
