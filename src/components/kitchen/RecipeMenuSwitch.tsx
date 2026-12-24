import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import { defaultMenuVisibility } from "@/core/kitchen/menuVisibility";
import { cn } from "@/lib/utils";
import type { Recipe } from "@/types/kitchen";

export function RecipeMenuSwitch({ recipe, onChange, compact = false }: {
  recipe: Pick<Recipe, "title" | "tags" | "showOnMenu">;
  onChange: (value: boolean | null) => void;
  compact?: boolean;
}) {
  const id = useId();
  const automatic = defaultMenuVisibility(recipe);
  const checked = recipe.showOnMenu ?? automatic;
  const manual = recipe.showOnMenu != null;
  return (
    <div className={cn(
      "flex items-center gap-3",
      !compact && "rounded-[8px] border border-border bg-card px-3 py-2 shadow-[var(--shadow-card)]",
    )}>
      <div className="flex-1">
        <label htmlFor={id} className="block cursor-pointer text-[14px]">在好友点菜页显示</label>
        {!compact && (
          <p id={`${id}-hint`} className="m-0 mt-0.5 text-xs text-muted-foreground">
            {!manual && !automatic ? "纯酱料默认隐藏" : "关闭后仍可自己加入聚餐"}
          </p>
        )}
      </div>
      {!compact && manual && (
        <button type="button" onClick={() => onChange(null)}
          className="h-10 shrink-0 cursor-pointer rounded-md px-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
          恢复默认
        </button>
      )}
      <Switch id={id} checked={checked} onCheckedChange={onChange}
        aria-describedby={compact ? undefined : `${id}-hint`} />
    </div>
  );
}
