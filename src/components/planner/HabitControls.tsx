import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { Button } from "@/components/ui/button";
import { PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function HabitInput({ className, ...props }: ComponentPropsWithoutRef<"input">) {
  return (
    <input
      className={cn(
        "h-10 min-w-0 w-full rounded-lg border border-input bg-card px-3 text-[15px] font-normal text-foreground",
        "placeholder:text-[var(--ic-tertiary)] focus:outline-none! focus:border-[var(--ic-ink)] focus:shadow-[inset_0_0_0_0.5px_var(--ic-ink)]",
        "pointer-coarse:h-12 pointer-coarse:text-base aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}

export const HabitChoice = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<"button">>(
  function HabitChoice({ className, ...props }, ref) {
    return (
      <Button
        ref={ref}
        type="button"
        variant="ghost"
        size="sm"
        className={cn(
          "touch-target h-9 gap-1 px-0 bg-muted/60 text-foreground transition-shadow",
          props["aria-pressed"] === true && "ic-selected font-semibold",
          className,
        )}
        {...props}
      />
    );
  },
);

export function HabitPickerContent(props: ComponentPropsWithoutRef<typeof PopoverContent>) {
  return (
    <PopoverContent
      align="end"
      collisionPadding={16}
      className="@container w-[var(--radix-popover-trigger-width)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto space-y-3"
      {...props}
    />
  );
}
