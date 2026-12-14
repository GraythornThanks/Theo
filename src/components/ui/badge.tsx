import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Icemint Contour Tag / Chip (DESIGN.md §4):
 * 6px radius (not a pill), pastel fill, foreground text; selected adds 1.5px Ink outline.
 */
const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[6px] px-2.5 py-0.5 text-[12.5px] font-medium text-foreground transition-shadow duration-150 select-none",
  {
    variants: {
      variant: {
        lavender: "bg-[var(--pastel-lavender)]",
        cream: "bg-[var(--pastel-cream)]",
        ice: "bg-[var(--pastel-ice)]",
        blush: "bg-[var(--pastel-blush)]",
        mint: "bg-[var(--pastel-mint)]",
        card: "bg-card shadow-[var(--shadow-card)] text-muted-foreground",
        teal: "bg-primary text-primary-foreground",
      },
      selected: {
        true: "shadow-[inset_0_0_0_1.5px_var(--ic-ink)] font-semibold text-foreground",
        false: "",
      },
    },
    defaultVariants: {
      variant: "ice",
      selected: false,
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, selected, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, selected }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
