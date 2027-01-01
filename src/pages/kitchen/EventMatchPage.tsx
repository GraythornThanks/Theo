import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Plus, Search, X } from "lucide-react";
import { MenuDishMeta } from "@/components/kitchen/MenuDishMeta";
import { RecipeBrowser } from "@/components/kitchen/RecipeBrowser";
import { Button } from "@/components/ui/button";
import { ScreenTitle } from "@/components/ui/screen-title";
import { filterMenu } from "@/core/kitchen/recipeCategories";
import { cn } from "@/lib/utils";
import { useKitchenStore } from "@/stores/kitchenStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";

export function EventMatchPage() {
  const navigate = useNavigate();
  const recipes = useRecipeStore((s) => s.recipes);
  const completedRecipes = useMemo(() => recipes.filter((r) => !r.isDraft), [recipes]);
  const managedTags = useRecipeStore((s) => s.managedTags);
  const activeEvent = useKitchenStore((s) => s.getActiveEvent());
  const toggleDishInActiveEvent = useKitchenStore((s) => s.toggleDishInActiveEvent);

  const [kw, setKw] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const orderedSet = useMemo(
    () => new Set((activeEvent?.orderedDishes || []).map((d) => d.recipeId)),
    [activeEvent],
  );

  const filtered = useMemo(
    () => filterMenu(completedRecipes, selectedTags, kw),
    [completedRecipes, selectedTags, kw],
  );

  return (
    <div className="recipe-scroll recipe-match h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-32">
      <div className="recipe-catalog max-w-5xl mx-auto">
        <div className="flex items-center -mx-1 mb-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => navigate("/events")}
            aria-label="返回聚餐"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </Button>
        </div>

        <header className="flex items-end justify-between gap-4 mb-4">
          <div className="min-w-0">
            <ScreenTitle bold="聚餐" light="选菜" />
            <p className="text-[13.5px] text-muted-foreground mt-1.5 mb-0 truncate">
              给「{activeEvent?.title || "聚餐"}」挑选菜品
            </p>
          </div>
          <div className="shrink-0 text-right leading-none tabular-nums">
            <span className="text-[13px] text-muted-foreground">已选 </span>
            <span className="text-[26px] font-semibold text-primary">{orderedSet.size}</span>
            <span className="text-[13px] text-muted-foreground"> 道</span>
          </div>
        </header>

        <search className="block mb-4">
          <div className="relative mb-2.5">
            <Search
              className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={kw}
              onChange={(e) => setKw(e.target.value)}
              placeholder="搜菜名或分类"
              aria-label="搜索菜谱"
              className="w-full h-11 rounded-[8px] bg-card border border-border pl-10 pr-10 text-[14px] text-foreground placeholder:text-muted-foreground shadow-[var(--shadow-card)] focus:outline-none focus:border-primary"
            />
            {kw && (
              <button
                type="button"
                onClick={() => setKw("")}
                aria-label="清空搜索"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-[6px] text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </search>

        <RecipeBrowser
          tags={managedTags}
          selectedTags={selectedTags}
          keyword={kw}
          onChange={tags => setSelectedTags(tags)}
        >
          {filtered.length === 0 ? (
            <div className="ic-card py-14 text-center">
              <p className="text-[14px] text-muted-foreground m-0">没有找到对应的菜。</p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setKw("");
                  setSelectedTags([]);
                }}
                className="mt-4"
              >
                看全部菜
              </Button>
            </div>
          ) : (
            <ul className="list-none m-0 p-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {filtered.map((r) => {
                const selected = orderedSet.has(r.id);
                return (
                  <li
                    key={r.id}
                    className={cn(
                      "ic-card px-3.5 py-3 flex items-center gap-3",
                      selected && "ic-selected",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className={cn(
                          "text-[15.5px] font-semibold leading-snug md:truncate",
                          selected ? "text-primary" : "text-foreground",
                        )}
                      >
                        {r.title}
                      </div>
                      <MenuDishMeta recipe={r} />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const status = await toggleDishInActiveEvent(r.id);
                        if (status === "locked") toast("这个聚餐已截单，不能再改菜", "error");
                      }}
                      aria-pressed={selected}
                      aria-label={selected ? `从聚餐移出 ${r.title}` : `点 ${r.title}`}
                      className={cn(
                        "shrink-0 inline-flex items-center justify-center gap-1 h-8 px-3 rounded-[6px] text-[12.5px] font-semibold cursor-pointer transition-colors",
                        selected
                          ? "bg-primary text-primary-foreground"
                          : "bg-[var(--pastel-mint)] text-foreground hover:bg-primary hover:text-primary-foreground",
                      )}
                    >
                      {selected ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{selected ? "已选" : "点菜"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </RecipeBrowser>
      </div>

      {/* Fixed Bottom Confirm Bar */}
      <div className="fixed bottom-0 left-0 md:left-[var(--nav-width)] right-0 z-30 bg-card/95 backdrop-blur-sm border-t border-border safe-bottom-bar">
        <div className="max-w-lg mx-auto px-3 py-2.5">
          <Button
            type="button"
            onClick={() => navigate("/events")}
            className="w-full h-11 text-[15px] tabular-nums"
          >
            选好了，回聚餐（{orderedSet.size} 道）
          </Button>
        </div>
      </div>
    </div>
  );
}

export default EventMatchPage;
