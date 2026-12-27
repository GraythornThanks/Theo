import { Cake, Heart } from "lucide-react";
import { anniversaryLabel } from "@/lib/anniversaries";
import { cn } from "@/lib/utils";
import type { AnniversaryKind } from "@/types/planner";

export const anniversaryPastel = (kind?: AnniversaryKind | null) => kind === "birthday" ? "pastel-cream" : "pastel-blush";

export function AnniversaryIcon({ kind, className }: { kind?: AnniversaryKind | null; className?: string }) {
  const birthday = kind === "birthday";
  const Icon = birthday ? Cake : Heart;
  return <Icon role="img" aria-label={anniversaryLabel(kind)}
    className={cn("shrink-0", birthday ? "text-[var(--pri-2)]" : "text-[var(--pri-3)]", className)} />;
}
