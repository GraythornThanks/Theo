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
      "peer shrink-0 rounded-full border-[1.6px] flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ic-ink)] focus-visible:ring-offset-2 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground active:scale-90",
      size === "sm" ? "h-[18px] w-[18px]" : "h-[22px] w-[22px]",
      PRI_RING[priority],
      className
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
      <Check className={cn(size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5")} strokeWidth={3} />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));
TaskCheckbox.displayName = "TaskCheckbox";

export { TaskCheckbox };
