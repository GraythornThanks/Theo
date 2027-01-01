import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Check,
  Dices,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { RecipeIdeas } from "@/components/kitchen/RecipeIdeas";
import { isPendingRecipe } from "@/core/kitchen/recipeIdeas";
import { RecipeCover } from "@/components/kitchen/RecipeCover";
import { RecipeCategoryBar } from "@/components/kitchen/RecipeCategoryBar";
import { ContourDrawing } from "@/components/contour/ContourDrawing";
import { BowlGlyphs } from "@/components/kitchen/Bowls";
import { RecipeSpice } from "@/components/kitchen/RecipeSpice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScreenTitle } from "@/components/ui/screen-title";
import { countPrepBowls } from "@/core/kitchen/parser";
import { isOnGuestMenu } from "@/core/kitchen/menuVisibility";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useKitchenStore } from "@/stores/kitchenStore";
import { usePlannerStore } from "@/stores/plannerStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";

export function RecipesPage() {
  const navigate = useNavigate();
  const compact = usePlannerStore(s => s.appearance === "indigo");

  const recipes = useRecipeStore((s) => s.recipes);
  const statusFilter = useRecipeStore((s) => s.statusFilter);
  const keyword = useRecipeStore((s) => s.keyword);
  const selectedFilterTags = useRecipeStore((s) => s.selectedFilterTags);
  const onlySignature = useRecipeStore((s) => s.onlySignature);
  const setStatusFilter = useRecipeStore((s) => s.setStatusFilter);
  const setKeyword = useRecipeStore((s) => s.setKeyword);
  const toggleSignatureCheck = useRecipeStore((s) => s.toggleSignatureCheck);
  const toggleTagCheck = useRecipeStore((s) => s.toggleTagCheck);
  const clearFilters = useRecipeStore((s) => s.clearFilters);
  const getAllIngredientTags = useRecipeStore((s) => s.getAllIngredientTags);
  const getVisibleRecipes = useRecipeStore((s) => s.getVisibleRecipes);
  const getCompletedRecipes = useRecipeStore((s) => s.getCompletedRecipes);
  const getDraftRecipes = useRecipeStore((s) => s.getDraftRecipes);

  const syncStatus = useAuthStore((s) => s.syncStatus);
  const refreshSnapshot = useAuthStore((s) => s.refreshSnapshot);

  const activeEvent = useKitchenStore((s) => s.getActiveEvent());
  const toggleDishInActiveEvent = useKitchenStore((s) => s.toggleDishInActiveEvent);

  const [randomDishId, setRandomDishId] = useState<string | null>(null);

  const [addingIdea, setAddingIdea] = useState(false);
  const ideas = statusFilter === "ideas";
  const ideaCount = recipes.filter(isPendingRecipe).length;
  const allTags = getAllIngredientTags();
  const visibleRecipes = getVisibleRecipes();
  const completedCount = getCompletedRecipes().length;
  const draftCount = getDraftRecipes().length;

  const orderedSet = useMemo(
    () => new Set((activeEvent?.orderedDishes || []).map((d) => d.recipeId)),
    [activeEvent],
  );

  const randomDish = useMemo(
    () => (randomDishId ? recipes.find((r) => r.id === randomDishId) || null : null),
    [randomDishId, recipes],
  );

  const handleRandomPick = () => {
    const pool = visibleRecipes.filter(r => !r.isDraft);
    if (pool.length === 0) {
      toast("当前筛选范围内暂无可抽取的菜谱");
      return;
    }
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setRandomDishId(picked.id);
  };

  const handleQuickOrder = async (recipeId: string, title: string) => {
    const status = await toggleDishInActiveEvent(recipeId);
    if (status === "locked") {
      toast("当前聚餐已截单锁定", "error");
      return;
    }
    toast(status === "added" ? `已加入聚餐：${title}` : `已移出聚餐：${title}`, "success");
  };

  const noFilter = !onlySignature && selectedFilterTags.length === 0;
  const totalInView = statusFilter === "draft" ? draftCount : completedCount;

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-28 md:pb-10">
      <div className="recipe-library max-w-5xl mx-auto">
        {/* Masthead */}
        <header className="flex items-center justify-between gap-2 mb-4">
          <ScreenTitle bold="私房" light="菜本" />
          <div className="flex items-center gap-1.5 shrink-0">
            {statusFilter === "completed" && <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleRandomPick}
              aria-label="随机抽一道菜"
              title="今天吃什么"
            >
              <Dices className="w-[18px] h-[18px]" aria-hidden="true" />
            </Button>}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() =>
                void refreshSnapshot("已同步云端最新数据")
              }
              aria-label="同步云端"
              title="刷新云端数据"
            >
              <RefreshCw
                className={cn(
                  "w-[18px] h-[18px]",
                  syncStatus === "syncing" && "animate-spin text-primary",
                )}
                aria-hidden="true"
              />
            </Button>
            <Button type="button" onClick={() => ideas ? setAddingIdea(true) : navigate("/recipes/new")} className="ml-0.5">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>新建</span>
            </Button>
          </div>
        </header>

        {/* Search & Single-Row Category Filters */}
        <search className="block mb-3">
          <div className="relative mb-2.5">
            <Search
              className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={ideas ? "搜菜名、来源或备注" : "搜菜名、食材或分类"}
              aria-label="搜索菜谱"
              className="w-full h-11 rounded-[8px] bg-card border border-border pl-10 pr-10 text-[14px] text-foreground placeholder:text-muted-foreground shadow-[var(--shadow-card)] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => setKeyword("")}
                aria-label="清空搜索"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-[6px] text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div role="group" aria-label="菜本视图" className="recipe-views grid grid-cols-3 gap-2 sm:flex sm:gap-2.5">
            {([
              ["completed", "菜谱", completedCount],
              ["ideas", "待收录", ideaCount],
              ["draft", "草稿箱", draftCount],
            ] as const).map(([key, label, count]) => (
              <button key={key} type="button" aria-pressed={statusFilter === key}
                onClick={() => {
                  if (key === statusFilter) return;
                  clearFilters();
                  setStatusFilter(key);
                  setAddingIdea(false);
                }}
                className={cn("inline-flex h-10 min-w-0 cursor-pointer items-center justify-center gap-1 rounded-md text-[13px] font-semibold sm:px-4",
                  statusFilter === key ? "ic-selected bg-[var(--pastel-mint)] text-foreground" : "bg-card text-muted-foreground shadow-[var(--shadow-card)] hover:text-foreground")}>
                {label} <span className="text-xs tabular-nums">{count}</span>
              </button>
            ))}
          </div>

          {!ideas && <div className="mt-2 sticky top-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-1 bg-background/95 backdrop-blur-xs">
            <RecipeCategoryBar label="按分类筛选，可多选">
              <button
                type="button"
                aria-pressed={noFilter}
                onClick={clearFilters}
                className={cn(
                  "shrink-0 inline-flex items-center gap-1 h-8 px-3 rounded-[6px] text-[13px] font-medium cursor-pointer transition-colors",
                  noFilter
                    ? "bg-card text-foreground font-semibold ic-selected"
                    : "bg-card text-muted-foreground hover:text-foreground shadow-[var(--shadow-card)]",
                )}
              >
                全部
              </button>
              <button
                type="button"
                aria-pressed={onlySignature}
                onClick={toggleSignatureCheck}
                className={cn(
                  "shrink-0 inline-flex items-center gap-1 h-8 px-3 rounded-[6px] text-[13px] font-medium cursor-pointer transition-colors",
                  onlySignature
                    ? "bg-[var(--pastel-blush)] text-foreground font-semibold ic-selected"
                    : "bg-card text-muted-foreground hover:text-foreground shadow-[var(--shadow-card)]",
                )}
              >
                <Star
                  className={cn(
                    "w-3.5 h-3.5",
                    onlySignature ? "fill-destructive text-destructive" : "text-destructive",
                  )}
                  aria-hidden="true"
                />
                <span>招牌</span>
              </button>
              {allTags.map((tag) => {
                const active = selectedFilterTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTagCheck(tag)}
                    className={cn(
                      "shrink-0 inline-flex items-center gap-1 h-8 px-3 rounded-[6px] text-[13px] font-medium cursor-pointer transition-colors",
                      active
                        ? "bg-[var(--pastel-mint)] text-foreground font-semibold ic-selected"
                        : "bg-card text-muted-foreground hover:text-foreground shadow-[var(--shadow-card)]",
                    )}
                  >
                    {tag}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => navigate("/tags")}
                className="shrink-0 inline-flex items-center gap-1 h-8 px-3 rounded-[6px] border border-dashed border-border text-[13px] font-medium text-muted-foreground hover:text-foreground hover:border-primary/60 cursor-pointer transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>管理分类</span>
              </button>
            </RecipeCategoryBar>
          </div>}
        </search>

        {ideas ? (
          <RecipeIdeas visible={visibleRecipes} adding={addingIdea} setAdding={setAddingIdea} />
        ) : <>
        {(!noFilter || keyword) && (
          <div className="mb-3 flex items-center justify-between gap-2 text-[13px]">
            <p className="m-0 text-muted-foreground tabular-nums">
              找到 <strong className="text-foreground">{visibleRecipes.length}</strong> / {totalInView} 道
            </p>
            <button type="button" onClick={clearFilters} className="cursor-pointer px-1 font-semibold text-primary">
              清空筛选
            </button>
          </div>
        )}

        {/* Container-Query Recipe Grid */}
        <section className="recipes-grid-container" aria-label="菜谱列表">
          {visibleRecipes.length === 0 ? (
            <div className="ic-card py-12 px-6 flex flex-col items-center justify-center text-center">
              <ContourDrawing variant="cookbook" className="w-40 h-28 mb-3" />
              <p className="text-[17px] font-semibold text-foreground m-0">
                {statusFilter === "draft"
                  ? "草稿箱是空的"
                  : recipes.length === 0
                    ? "菜本还没有菜谱"
                    : "没有找到匹配的菜"}
              </p>
              <p className="text-[13px] text-muted-foreground mt-1.5 mb-4 max-w-xs">
                {statusFilter === "draft"
                  ? "填好菜名就会出现在这里。还没填菜名的内容，点「新建」可在本机继续写。"
                  : recipes.length === 0
                    ? "点击右上角「新建」记下第一道拿手菜，或直接粘贴菜谱文本自动拆解。"
                    : "换个分类，或者清空搜索词再试试。"}
              </p>
              {selectedFilterTags.length > 0 || onlySignature || keyword ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    clearFilters();
                    setKeyword("");
                  }}
                >
                  显示全部菜谱
                </Button>
              ) : (
                <Button type="button" onClick={() => navigate("/recipes/new")}>
                  <Plus className="w-4 h-4" />
                  新建菜谱
                </Button>
              )}
            </div>
          ) : (
            <div className="recipes-grid">
              {visibleRecipes.map((r) => {
                const bowls = countPrepBowls(r.ingredientBowls || []);
                const isOrdered = orderedSet.has(r.id);
                const coverSrc = r.coverImage;

                return (
                  <article
                    key={r.id}
                    className={cn(
                      "recipe-tile ic-card card-stretched flex flex-col overflow-hidden transition-shadow hover:shadow-[var(--shadow-card-hover)]",
                      isOrdered && "ic-selected",
                    )}
                  >
                    {coverSrc && (
                      <RecipeCover
                        src={coverSrc}
                        alt=""
                        loading="lazy"
                        className="recipe-photo w-full aspect-[4/3] object-cover"
                      />
                    )}
                    <div className="recipe-copy flex-1 flex flex-col p-3.5 pb-14">
                      <div className="recipe-flags flex flex-wrap items-center gap-1.5 mb-1 min-h-[18px]">
                        {r.isSignature && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] bg-[var(--pastel-blush)] text-[#B83B32] dark:text-[#F89C94] text-[11px] font-semibold">
                            <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                            招牌
                          </span>
                        )}
                        {r.isDraft && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-[5px] bg-[var(--pastel-cream)] text-foreground text-[11px] font-semibold">
                            草稿
                          </span>
                        )}
                        {!r.isDraft && !isOnGuestMenu(r) && (
                          <span className="inline-flex items-center gap-1 rounded-[5px] bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                            <EyeOff className="size-3" aria-hidden="true" />
                            点菜页隐藏
                          </span>
                        )}
                        <RecipeSpice level={r.spiceLevel} compact />
                      </div>

                      <h2 className="m-0 text-[16.5px] font-semibold leading-snug text-foreground">
                        <Link to={`/recipes/${r.id}${r.isDraft && r.idea ? "/edit" : ""}`} className="card-link">
                          {r.title}
                        </Link>
                      </h2>

                      <div className="mt-1.5 text-[12px] text-muted-foreground truncate tabular-nums">
                        {r.steps.length} 步
                        {(r.isDraft || compact) && bowls > 0 && <span className="ml-2">{bowls} 碗</span>}
                        {compact && !r.isDraft && !bowls && <span className="ml-2">只用调料</span>}
                        {r.tags.length > 0 && (
                          <span className="ml-2">{r.tags.slice(0, 3).join(" · ")}</span>
                        )}
                      </div>
                    </div>

                    <div className="recipe-actions absolute left-3.5 right-2.5 bottom-2.5 flex items-center justify-between gap-2 pointer-events-none">
                      {r.isDraft ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="card-action pointer-events-auto w-full"
                          onClick={() => navigate(`/recipes/${r.id}/edit`)}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          继续编辑
                        </Button>
                      ) : (
                        <>
                          {!compact && (
                            <span className="flex items-center text-[12px] text-muted-foreground tabular-nums whitespace-nowrap min-w-0">
                              {bowls > 0 ? <BowlGlyphs count={bowls} className="text-primary" /> : "只用调料"}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleQuickOrder(r.id, r.title)}
                            aria-pressed={isOrdered}
                            aria-label={isOrdered ? `从聚餐移出 ${r.title}` : `点 ${r.title}`}
                            className={cn(
                              "order-button card-action pointer-events-auto shrink-0 inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-[6px] text-[12.5px] font-semibold cursor-pointer transition-colors",
                              isOrdered
                                ? "bg-primary text-primary-foreground"
                                : "bg-[var(--pastel-mint)] text-foreground hover:bg-primary hover:text-primary-foreground",
                            )}
                          >
                            {isOrdered ? (
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{isOrdered ? "已点" : "点菜"}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
        </>}
      </div>

      {/* Random Dish Modal */}
      <Dialog open={Boolean(randomDish)} onOpenChange={(open) => !open && setRandomDishId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>今天吃这道</DialogTitle>
          </DialogHeader>
          {randomDish && (
            <div className="flex flex-col gap-5">
              <div className="py-5 px-3 rounded-[8px] bg-[var(--pastel-mint)] text-center">
                <div className="text-[26px] font-semibold leading-tight text-foreground">
                  {randomDish.title}
                </div>
                <div className="flex items-center justify-center gap-2.5 mt-3 text-[13px] text-muted-foreground tabular-nums flex-wrap">
                  <BowlGlyphs
                    count={countPrepBowls(randomDish.ingredientBowls || [])}
                    className="text-primary"
                  />
                  <span>{randomDish.steps.length} 步</span>
                  <RecipeSpice level={randomDish.spiceLevel} />
                  {randomDish.tags.length > 0 && <span>{randomDish.tags.join(" · ")}</span>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Button type="button" variant="secondary" onClick={handleRandomPick}>
                  <Dices className="w-4 h-4" aria-hidden="true" />
                  换一道
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const id = randomDish.id;
                    setRandomDishId(null);
                    navigate(`/recipes/${id}`);
                  }}
                >
                  看做法
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default RecipesPage;
