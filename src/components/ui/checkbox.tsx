import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Icemint Contour Step / Task Circle Checkbox (DESIGN.md §4):
 * Unchecked: crisp 1.5px ring (priority ring or #C3CCD2)
 * Checked: solid Teal #2BB7BA circle with bold white check
 */
export interface TaskCheckboxProps
  extends React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> {
  priority?: 0 | 1 | 2 | 3;
  size?: "sm" | "md";
}

const PRI_RING: Record<0 | 1 | 2 | 3, string> = {
  3: "border-[var(--pri-3)] bg-[color-mix(in_oklab,var(--pri-3)_8%,transparent)]",
  2: "border-[var(--pri-2)] bg-[color-mix(in_oklab,var(--pri-2)_8%,transparent)]",
  1: "border-[var(--pri-1)] bg-[color-mix(in_oklab,var(--pri-1)_8%,transparent)]",
  0: "border-[var(--ic-ring-rest)] bg-transparent",
};

const TaskCheckbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  TaskCheckboxProps
>(({ className, priority = 0, size = "md", ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      "task-checkbox peer group/check shrink-0 flex items-center justify-center cursor-pointer",
      size === "sm" ? "h-[18px] w-[18px]" : "h-[22px] w-[22px]",
      className
    )}
    {...props}
  >
    <span
      className={cn(
        "grid size-full place-items-center rounded-full border-[1.6px] transition-all duration-150 group-active/check:scale-90 group-data-[state=checked]/check:border-primary group-data-[state=checked]/check:bg-primary group-data-[state=checked]/check:text-primary-foreground",
        size === "sm" ? "max-h-[18px] max-w-[18px]" : "max-h-[22px] max-w-[22px]",
        PRI_RING[priority]
      )}
    >
      <CheckboxPrimitive.Indicator>
        <Check className={cn(size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5")} strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </span>
  </CheckboxPrimitive.Root>
));
TaskCheckbox.displayName = "TaskCheckbox";

export { TaskCheckbox };
