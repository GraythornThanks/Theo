import type { Recipe } from "@/types/kitchen";
import { RecipeSpice } from "./RecipeSpice";

export function MenuDishMeta({ recipe }: { recipe: Pick<Recipe, "spiceLevel" | "tags"> }) {
  if (!recipe.spiceLevel && !recipe.tags.length) return null;

  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-foreground">
      <RecipeSpice level={recipe.spiceLevel} />
      {recipe.tags.length > 0 && (
        <span className="truncate">{recipe.tags.slice(0, 2).join(" · ")}</span>
      )}
    </span>
  );
}
