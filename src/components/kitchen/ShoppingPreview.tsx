import { useMemo, useState } from "react";
import { ArrowRight, Check, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { previewShopping, sameShoppingRow, type ShoppingChange, type ShoppingPreview } from "@/core/kitchen/shoppingPlan";
import { useKitchenStore } from "@/stores/kitchenStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";
import type { MealEvent, ShoppingItem } from "@/types/kitchen";

export function amountBreakdown(item: ShoppingItem) {
  const p = item.plan;
  return [
    p && `菜谱需 ${p.demand}`,
    item.inFridgeHint,
    p?.purchased && `已买 ${p.purchased}`,
    p?.extra && `另加 ${p.extra}`,
    p?.override && "手动指定用量",
  ].filter(Boolean).join(" · ");
}

function ChangeRow({ before, after }: ShoppingChange) {
  const item = (after ?? before)!;
  const label = !after ? "移出" : after.isStaple ? "常备" : after.plan?.purchased ? "补买" : before ? "调整" : "新增";
  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={after ? "text-primary text-xs" : "text-destructive text-xs"}>{label}</span>
        <strong className="flex-1 [overflow-wrap:anywhere]">{item.standardName}</strong>
        <span className="flex items-center gap-1 tabular-nums">
          {before && before.displayAmount !== after?.displayAmount && (
            <s className="text-muted-foreground">{before.displayAmount}</s>
          )}
          {before && after && before.displayAmount !== after.displayAmount && <ArrowRight className="size-3.5" />}
          {after && <b>{after.isStaple ? "不用买" : after.displayAmount}</b>}
        </span>
      </div>
      <div className="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
        {after && <div>{amountBreakdown(after)}</div>}
        {item.sources.join("、")}
      </div>
    </li>
  );
}

function visibleChanges(preview: ShoppingPreview) {
  return preview.changes.filter(c => (c.after && !c.after.isStaple) || (c.before && !c.before.isStaple));
}

// An unrelated sync can reorder server fields or add null defaults and
// timestamps. Ask for another review only if the actual calculation changed.
function samePreview(a: ShoppingPreview, b: ShoppingPreview) {
  if (a.event.id !== b.event.id || a.changes.length !== b.changes.length ||
      a.covered.length !== b.covered.length) return false;
  const byId = new Map(b.changes.map(change => [(change.after ?? change.before)!.id, change]));
  const covered = new Map(b.covered.map(row => [row.id, row]));
  return a.covered.every(row => sameShoppingRow(row, covered.get(row.id))) &&
    a.changes.every(({ before, after }) => {
      const other = byId.get((after ?? before)!.id);
      return other && sameShoppingRow(before ?? undefined, other.before ?? undefined) &&
        sameShoppingRow(after ?? undefined, other.after ?? undefined);
    });
}

/** Both entry points review the exact same calculation before committing. */
export function useShoppingPreview(event: MealEvent | null, onApplied?: () => void) {
  const recipes = useRecipeStore(s => s.recipes);
  const shoppingItems = useKitchenStore(s => s.shoppingItems);
  const fridgeItems = useKitchenStore(s => s.fridgeItems);
  const pantryStaples = useKitchenStore(s => s.pantryStaples);
  const ingredientZoneMap = useKitchenStore(s => s.ingredientZoneMap);
  const [review, setReview] = useState<ShoppingPreview | null>(null);
  const preview = useMemo(() => event && previewShopping(event, recipes,
    { shoppingItems, fridgeItems, pantryStaples, ingredientZoneMap }),
  [event, recipes, shoppingItems, fridgeItems, pantryStaples, ingredientZoneMap]);
  const linked = shoppingItems.some(r => r.plan && r.plan.eventId === event?.id);
  const changes = review ? visibleChanges(review) : [];
  const stale = review && (!preview || !samePreview(preview, review));
  const open = () => setReview(preview);
  const apply = () => {
    if (!review || stale) return;
    const kitchen = useKitchenStore.getState();
    const latest = kitchen.getActiveEvent();
    if (!latest) return setReview(null);
    const now = previewShopping(latest, useRecipeStore.getState().recipes, kitchen);
    if (!samePreview(now, review)) {
      setReview(now);
      toast("菜单或清单有变化，请核对新数量");
      return;
    }
    const applied = kitchen.rebuildShoppingFromEvent(review.event.id);
    setReview(null);
    if (applied.length) {
      toast({
        message: `已更新「${review.event.title}」的买菜清单`, tone: "success",
        onUndo: () => {
          if (!useKitchenStore.getState().undoShoppingChanges(applied)) {
            toast("相关食材已有变化，已保留最新清单", "error");
          }
        },
      });
    }
    onApplied?.();
  };

  return {
    open,
    changed: preview && linked ? visibleChanges(preview).length : 0,
    dialog: review && (
      <Dialog open onOpenChange={value => !value && setReview(null)}>
        <DialogContent className="w-[min(480px,calc(100vw-24px))] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden p-4 sm:p-5">
          <DialogHeader>
            <DialogTitle>核对买菜清单</DialogTitle>
            <DialogDescription>
              {review.event.title} · {review.next.filter(i => !i.isStaple && !i.checked).length} 样待买
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-y-auto min-h-0">
            <p className="rounded-md bg-[var(--pastel-mint)] m-0 px-3 py-2 text-xs leading-relaxed">
              先扣除已买和冰箱里能换算的数量，保留手动加项。不会修改冰箱库存。
            </p>
            {changes.length ? (
              <ul className="m-0 list-none divide-y divide-border p-0">
                {changes.map(change => <ChangeRow key={(change.after ?? change.before)!.id} {...change} />)}
              </ul>
            ) : <p className="text-sm my-4">没有需要调整的待买项</p>}
            {!!review.covered.length && (
              <details className="text-xs text-muted-foreground border-t pt-2">
                <summary className="py-1 cursor-pointer text-foreground">已满足 {review.covered.length} 样</summary>
                {review.covered.map(item => (
                  <p key={item.id} className="my-2 leading-relaxed">
                    <Check className="inline size-3.5 mr-1 text-primary" />
                    <b>{item.standardName}</b> · {item.isStaple ? "调料架已有" : amountBreakdown(item)}
                    <br />{item.sources.join("、")}
                  </p>
                ))}
              </details>
            )}
          </div>
          <div>
            {stale && <p role="alert" className="text-sm text-destructive mt-0">其他操作改变了菜单或清单，请重新核对。</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setReview(null)}>取消</Button>
              {stale ? (
                <Button onClick={open} disabled={!preview}><RefreshCw className="size-4" />更新预览</Button>
              ) : (
                <Button onClick={apply}>{review.changes.length ? "确认更新" : onApplied ? "查看清单" : "完成"}</Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    ),
  };
}
