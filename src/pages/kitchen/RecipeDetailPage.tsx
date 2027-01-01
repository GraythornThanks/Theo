import React, { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Pencil,
  Play,
  Star,
  Timer,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { RecipeCover } from "@/components/kitchen/RecipeCover";
import { RecipeReference } from "@/components/kitchen/RecipeReference";
import { RecipeMenuSwitch } from "@/components/kitchen/RecipeMenuSwitch";
import { Bowl, isSeasoningBatch, SeasoningShelf } from "@/components/kitchen/Bowls";
import { RecipeSpice } from "@/components/kitchen/RecipeSpice";
import { StepHeatBadge } from "@/components/kitchen/StepHeatBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { countPrepBowls } from "@/core/kitchen/parser";
import { buildStepSegments } from "@/core/kitchen/timerTokens";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useKitchenStore } from "@/stores/kitchenStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { formatClock, useTimerStore } from "@/stores/timerStore";
import { toast } from "@/stores/toastStore";

export function RecipeDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.role);
  const recipe = useRecipeStore((s) => s.recipes.find((r) => r.id === id));
  const removeRecipe = useRecipeStore((s) => s.removeRecipe);
  const toggleSignature = useRecipeStore((s) => s.toggleSignature);
  const upsertRecipe = useRecipeStore((s) => s.upsertRecipe);
  const markRecipeCompleted = useRecipeStore((s) => s.markRecipeCompleted);

  const activeEvent = useKitchenStore((s) => s.getActiveEvent());
  const addDishToEvent = useKitchenStore((s) => s.addDishToEvent);

  const timers = useTimerStore((s) => s.timers);
  const tapRecipeTimeTag = useTimerStore((s) => s.tapRecipeTimeTag);
  const getTimer = useTimerStore((s) => s.getTimer);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const batches = recipe?.ingredientBowls || [];
  const prepBowlCount = useMemo(() => countPrepBowls(batches), [batches]);
  const isOrdered = Boolean(
    recipe && activeEvent?.orderedDishes.some((d) => d.recipeId === recipe.id),
  );

  if (!recipe) {
    return (
      <div className="h-full overflow-y-auto px-4 py-16 text-center">
        <p className="text-muted-foreground mb-4 text-[14px]">未找到该菜谱，可能已被移除。</p>
        <Button type="button" onClick={() => navigate("/recipes")}>
          返回菜本
        </Button>
      </div>
    );
  }

  const noteText = recipe.note || recipe.pinnedTip || "";
  const coverSrc = recipe.coverImage;
  const canEdit = role === "owner";

  const handleOrder = async () => {
    if (isOrdered) {
      navigate("/events");
      return;
    }
    const status = await addDishToEvent(recipe.id);
    if (status === "locked") {
      toast("当前聚餐已截单", "error");
      return;
    }
    toast(`已加入「${activeEvent?.title || "本场聚餐"}」`, "success");
  };

  const handleDelete = async () => {
    await removeRecipe(recipe.id);
    setConfirmDeleteOpen(false);
    toast(`已删除「${recipe.title}」`);
    navigate("/recipes", { replace: true });
  };

  const prepBatches = batches.filter((b) => !isSeasoningBatch(b));
  const seasoningBatches = batches.filter(isSeasoningBatch);

  // Keep the absolutely positioned sr-only step labels inside this scroller
  // so long recipes don't also make the document scroll.
  return (
    <div className="relative h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-32">
      <div className="max-w-5xl mx-auto">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 -mx-1 mb-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => navigate("/recipes")}
            aria-label="返回菜本"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </Button>

          {canEdit && (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => void toggleSignature(recipe.id)}
                aria-label={recipe.isSignature ? "取消招牌" : "设为招牌"}
                aria-pressed={Boolean(recipe.isSignature)}
                className={recipe.isSignature ? "text-destructive" : ""}
              >
                <Star
                  className={cn("w-5 h-5", recipe.isSignature && "fill-destructive")}
                  aria-hidden="true"
                />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => navigate(`/recipes/${recipe.id}/edit`)}
                aria-label="编辑菜谱"
              >
                <Pencil className="w-[18px] h-[18px]" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="删除菜谱"
                className="hover:text-destructive"
              >
                <Trash2 className="w-[18px] h-[18px]" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>

        {/* Header */}
        <header className="mb-6">
          {coverSrc && (
            <RecipeCover
              src={coverSrc}
              alt={recipe.title}
              className="w-full max-h-80 object-cover rounded-[8px] mb-4 shadow-[var(--shadow-card)]"
            />
          )}
          {(recipe.isSignature || recipe.isDraft || recipe.spiceLevel) && (
            <div className="flex flex-wrap items-center gap-2 mb-2 text-[12.5px] font-semibold">
              {recipe.isSignature && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-[var(--pastel-blush)] text-[#B83B32] dark:text-[#F89C94]">
                  <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  招牌菜
                </span>
              )}
              {recipe.isDraft && (
                <span className="px-2 py-0.5 rounded-[5px] bg-[var(--pastel-cream)] text-foreground">
                  草稿
                </span>
              )}
              <RecipeSpice level={recipe.spiceLevel} />
            </div>
          )}
          <h1 className="text-[28px] sm:text-[34px] font-semibold leading-[1.15] tracking-tight text-foreground m-0">
            {recipe.title}
          </h1>
          {(recipe.tags.length > 0 || (canEdit && !recipe.isDraft)) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
              {recipe.tags.length > 0 && (
                <p className="m-0 text-[13.5px] text-muted-foreground">{recipe.tags.join("  ·  ")}</p>
              )}
              {canEdit && !recipe.isDraft && (
                <RecipeMenuSwitch compact recipe={recipe} onChange={(showOnMenu) => {
                  void upsertRecipe({ ...recipe, showOnMenu, updatedAt: new Date().toISOString() });
                }} />
              )}
            </div>
          )}
          {recipe.idea && <div className="mt-3"><RecipeReference idea={recipe.idea} /></div>}
          {noteText && (
            <p className="mt-4 mb-0 pl-3.5 py-1 border-l-[3px] border-[#C98223] text-[14.5px] text-foreground leading-relaxed max-w-[40em]">
              {noteText}
            </p>
          )}
        </header>

        {/* 12-Col Countertop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-6 items-start">
          {/* Sticky Bowls */}
          <section className="lg:col-span-5 lg:sticky lg:top-4" aria-labelledby="bowls-heading">
            <h2
              id="bowls-heading"
              className="text-[15px] font-semibold text-foreground m-0 mb-3 tabular-nums"
            >
              {prepBowlCount > 0 ? `用料（${prepBowlCount} 碗）` : "用料"}
            </h2>

            {prepBatches.length > 0 && (
              <div className="recipe-prep grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-x-3 gap-y-4 mb-5 items-start">
                {prepBatches.map((batch) => (
                  <Bowl key={batch.id} batch={batch} index={batches.indexOf(batch)} />
                ))}
              </div>
            )}

            {seasoningBatches.map((batch) => (
              <div key={batch.id} className="ic-card p-3.5 mb-3">
                <SeasoningShelf batch={batch} />
              </div>
            ))}
          </section>

          {/* Steps */}
          <section className="lg:col-span-7" aria-labelledby="steps-heading">
            <h2
              id="steps-heading"
              className="text-[15px] font-semibold text-foreground m-0 mb-3 tabular-nums"
            >
              步骤（{recipe.steps.length}）
            </h2>

            {recipe.steps.length === 0 ? (
              <div className="ic-card py-10 text-center text-[13.5px] text-muted-foreground">
                还没写做法。
              </div>
            ) : (
              <ol className="recipe-steps ic-card list-none m-0 p-2 sm:p-3 divide-y divide-border">
                {recipe.steps.map((step) => {
                  const segments = buildStepSegments(step);
                  return (
                    <li
                      key={step.stepNo}
                      className="grid grid-cols-[2.25rem_1fr] gap-x-3 py-3.5 px-2"
                    >
                      <span
                        aria-hidden="true"
                        className="text-[24px] font-semibold leading-none text-primary tabular-nums text-right pt-0.5"
                      >
                        {step.stepNo}
                      </span>
                      <div className="text-[16px] text-foreground leading-[1.75] max-w-[36em]">
                        <span className="sr-only">第 {step.stepNo} 步：</span>
                        <StepHeatBadge heat={step.heat} inline />
                        {segments.map((seg) => {
                          if (seg.type === "text") {
                            return <span key={seg.key}>{seg.content}</span>;
                          }
                          const running = getTimer(recipe.id, seg.key);
                          const stateClass = running
                            ? running.paused
                              ? "is-paused"
                              : "is-running"
                            : "";
                          void timers;
                          return (
                            <button
                              key={seg.key}
                              type="button"
                              onClick={() =>
                                void tapRecipeTimeTag({
                                  recipeId: recipe.id,
                                  recipeTitle: recipe.title,
                                  stepNo: step.stepNo,
                                  segKey: seg.key,
                                  label: seg.label,
                                  seconds: seg.seconds,
                                })
                              }
                              className={cn("time-chip", stateClass)}
                            >
                              <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {running ? formatClock(running.remainingSec) : seg.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>

      {/* Fixed Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 md:left-[var(--nav-width)] right-0 z-30 bg-card/95 backdrop-blur-sm border-t border-border safe-bottom-bar">
        <div className="max-w-3xl mx-auto px-3 py-2.5 flex items-center gap-2.5">
          {recipe.isDraft && canEdit ? (
            <Button
              type="button"
              onClick={async () => {
                const ok = await markRecipeCompleted(recipe.id);
                if (ok) {
                  toast("已转为正式菜谱", "success");
                } else {
                  toast("至少写 1 步做法，才能转为正式菜谱", "error");
                }
              }}
              className="flex-1 h-12 text-[15px]"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>转为正式菜谱</span>
            </Button>
          ) : (
            <>
              {canEdit && (
                <Button
                  type="button"
                  variant={isOrdered ? "secondary" : "outline"}
                  onClick={() => void handleOrder()}
                  className={cn(
                    "flex-1 h-12 text-[14.5px]",
                    isOrdered && "bg-[var(--pastel-mint)] text-foreground ic-selected",
                  )}
                >
                  {isOrdered ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{isOrdered ? "已点，去看聚餐" : "加入聚餐"}</span>
                </Button>
              )}
              {recipe.steps.length > 0 && (
                <Button
                  type="button"
                  onClick={() => navigate(`/recipes/${recipe.id}/cook`)}
                  className="flex-1 h-12 text-[15px]"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>开始跟做</span>
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>删除这道菜？</DialogTitle>
            <DialogDescription>
              「<strong>{recipe.title}</strong>」会从菜本里移除，删除后无法恢复。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={() => setConfirmDeleteOpen(false)}>
              取消
            </Button>
            <Button type="button" variant="destructive" onClick={() => void handleDelete()}>
              删除菜谱
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default RecipeDetailPage;
