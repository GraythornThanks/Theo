import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Icemint Contour Segmented Control (DESIGN.md §4):
 * Row of equal 6px-radius white-card segments with 6px gaps.
 * Resting = white card + Secondary medium label.
 * Selected = white card + 1.5px Ink inset outline + Bold foreground label.
 */
export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  className?: string;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  ariaLabel: string;
  size?: "sm" | "md";
  className?: string;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = "md",
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("inline-flex flex-wrap items-center gap-1.5", className)}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-card shadow-[var(--shadow-card)] transition-all duration-150 cursor-pointer whitespace-nowrap",
              size === "sm" ? "h-8 px-2.5 text-[12.5px]" : "h-9 px-3 text-[13.5px]",
              active
                ? "shadow-[inset_0_0_0_1.5px_var(--ic-ink)] font-semibold text-foreground"
                : "font-medium text-muted-foreground hover:text-foreground",
              opt.className
            )}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
