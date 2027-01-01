import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** Button intent and size stay stable when the device appearance changes. */
const buttonVariants = cva(
  "ui-button inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-[14px] font-semibold transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ic-ink)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:opacity-92 active:opacity-85",
        secondary:
          "bg-card text-foreground shadow-[var(--secondary-stroke)] hover:bg-[var(--ic-hover)] active:opacity-85",
        outline:
          "bg-card text-foreground border border-border hover:bg-[var(--ic-hover)]",
        ghost:
          "bg-transparent text-muted-foreground hover:bg-[var(--ic-hover)] hover:text-foreground font-medium",
        destructive:
          "bg-destructive text-destructive-foreground hover:opacity-90 active:opacity-85",
        text: "bg-transparent text-foreground font-medium hover:text-muted-foreground px-2 h-auto py-1",
      },
      size: {
        default: "h-10 px-4",
        slab: "h-12 w-full px-5 text-[15.5px]",
        sm: "h-8 px-3 text-[13px]",
        xs: "h-7 px-2.5 text-[12px]",
        icon: "h-9 w-9 p-0",
        "icon-sm": "h-7 w-7 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        data-variant={variant ?? "default"}
        data-size={size ?? "default"}
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
