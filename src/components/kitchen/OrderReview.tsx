import { Check, ChevronUp, ClipboardList, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatOrderers } from "@/core/kitchen/diners";
import type { InviteEvent, OrderedDish, Recipe } from "@/types/kitchen";
import { RecipeSpice } from "./RecipeSpice";

type DishSummary = Pick<Recipe, "id" | "title" | "spiceLevel">;

export function OrderedDishList({ dishes, recipes }: { dishes: OrderedDish[]; recipes: DishSummary[] }) {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  if (!dishes.length) {
    return <p className="m-0 py-10 text-center text-muted-foreground">还没有点菜</p>;
  }

  return (
    <ul aria-label="已点菜品" className="m-0 list-none divide-y divide-border p-0">
      {dishes.map((dish) => {
        const recipe = byId.get(dish.recipeId);
        return (
          <li key={dish.recipeId} className="flex items-start gap-3 py-3.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[16px] font-semibold leading-snug">{recipe?.title || dish.recipeId}</span>
                <RecipeSpice level={recipe?.spiceLevel} />
              </div>
              <div className="mt-1 text-[13px] text-muted-foreground">{formatOrderers(dish.orderedBy)}点的</div>
            </div>
            <span className="shrink-0 text-[14px] font-semibold tabular-nums">{dish.portions || 1} 份</span>
          </li>
        );
      })}
    </ul>
  );
}

interface OrderReviewProps {
  event: InviteEvent | null;
  recipes: DishSummary[];
  busy?: boolean;
  reviewFailed?: boolean;
  onReview?: () => void;
  onAdd: () => void;
  onConfirm: () => void;
}

export function OrderReview({
  event,
  recipes,
  busy,
  reviewFailed,
  onReview,
  onAdd,
  onConfirm,
}: OrderReviewProps) {
  const dishes = event?.orderedDishes ?? [];
  const editable = event?.status === "open";

  return (
    <Dialog onOpenChange={(open) => {
      if (open) onReview?.();
    }}>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card safe-bottom-bar">
        <div className="mx-auto max-w-lg px-2 pt-2.5 pb-0.5">
          <DialogTrigger asChild>
            <Button type="button" disabled={busy} className="h-12 w-full text-[15px]">
              <ClipboardList className="size-[18px]" aria-hidden="true" />
              <span>已点菜单</span>
              <span className="tabular-nums" aria-live="polite">{dishes.length} 道</span>
              <ChevronUp className="ml-auto size-5" aria-hidden="true" />
            </Button>
          </DialogTrigger>
        </div>
      </div>
      <DialogContent className="top-auto bottom-0 flex max-h-[85dvh] w-full max-w-lg translate-y-0 flex-col gap-0 overflow-hidden rounded-b-none p-0 sm:bottom-4 sm:rounded-[8px]">
        <DialogHeader className="shrink-0 border-b border-border bg-pastel-mint py-4 pl-5 pr-14">
          <DialogTitle>已点菜单</DialogTitle>
          <DialogDescription className="flex gap-2 tabular-nums whitespace-nowrap">
            {event?.title && <span className="truncate">{event.title}</span>}
            {busy ? "正在更新菜单…" : `共 ${dishes.length} 道`}
            {!editable && (event?.status === "locked" ? " · 已截单" : " · 已归档")}
          </DialogDescription>
        </DialogHeader>
        {reviewFailed && (
          <div role="alert" className="flex shrink-0 items-center justify-between gap-2 bg-pastel-cream px-5 py-2 text-[13px]">
            菜单未能刷新，请重试
            <Button type="button" size="sm" variant="outline" onClick={onReview}>重试</Button>
          </div>
        )}
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5" aria-busy={busy}>
          <OrderedDishList dishes={dishes} recipes={recipes} />
        </div>
        {editable && (
          <div className="shrink-0 border-t border-border safe-bottom-bar">
            <div className="flex gap-3 px-2 pt-3 pb-1">
              <DialogClose asChild>
                <Button type="button" variant="secondary" className="h-11 flex-1" onClick={onAdd}>
                  <Plus className="size-4" aria-hidden="true" />
                  加菜
                </Button>
              </DialogClose>
              <DialogClose asChild>
                <Button
                  type="button"
                  className="h-11 flex-[2]"
                  disabled={busy || reviewFailed || !dishes.length}
                  onClick={onConfirm}
                >
                  <Check className="size-4" aria-hidden="true" />
                  确定点餐
                </Button>
              </DialogClose>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
