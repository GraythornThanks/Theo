import type { LunarDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function LunarLabel({ value, className }: { value: LunarDate | null; className?: string }) {
  if (!value) return null;
  return (
    <span
      title={value.full}
      className={cn(
        "whitespace-nowrap text-[11px] text-muted-foreground",
        value.day === "初一" && "font-semibold text-foreground",
        value.term && "font-semibold text-[var(--marker-mint)]",
        value.festival && "font-semibold text-[var(--pri-3)]",
        className
      )}
    >
      {value.short}
    </span>
  );
}
