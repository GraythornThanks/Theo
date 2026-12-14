import React from "react";
import { cn } from "@/lib/utils";

/**
 * Icemint Contour Two-Weight Title (DESIGN.md §3):
 * Chinese uses Semibold (600) on the key word + Light (300) on the rest.
 * Same size, same colour (#2A2F33) — only weight changes.
 */
interface ScreenTitleProps {
  bold: string;
  light?: string;
  icon?: React.ReactNode;
  className?: string;
}

export function ScreenTitle({ bold, light, icon, className }: ScreenTitleProps) {
  return (
    <h1
      className={cn(
        "m-0 flex items-center gap-2.5 text-[24px] sm:text-[27px] leading-[1.15] tracking-[-0.01em] text-foreground min-w-0",
        className
      )}
    >
      {icon && <span className="shrink-0 flex items-center">{icon}</span>}
      <span className="truncate">
        <span className="font-semibold">{bold}</span>
        {light ? <span className="font-light">{light}</span> : null}
      </span>
    </h1>
  );
}
