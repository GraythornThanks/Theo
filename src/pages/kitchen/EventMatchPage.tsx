import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Plus, Search, X } from "lucide-react";
import { BowlGlyphs } from "@/components/kitchen/Bowls";
import { Button } from "@/components/ui/button";
import { ScreenTitle } from "@/components/ui/screen-title";
import { countPrepBowls } from "@/core/kitchen/parser";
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
  const [selectedTag, setSelectedTag] = useState("");

  const orderedSet = useMemo(
    () => new Set((activeEvent?.orderedDishes || []).map((d) => d.recipeId)),
    [activeEvent],
  );

  const filtered = useMemo(() => {
    const q = kw.trim().toLowerCase();
    return completedRecipes.filter((r) => {
      if (selectedTag && !r.tags.includes(selectedTag)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) || r.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [completedRecipes, kw, selectedTag]);

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-32">
      <div className="max-w-5xl mx-auto">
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

          <div
            role="group"
            aria-label="按分类筛选"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap py-1"
          >
            <button
              type="button"
              aria-pressed={!selectedTag}
              onClick={() => setSelectedTag("")}
              className={cn(
                "shrink-0 h-8 px-3 rounded-[6px] text-[13px] cursor-pointer transition-colors",
                !selectedTag
                  ? "bg-card text-foreground font-semibold ic-selected"
                  : "bg-card text-muted-foreground hover:text-foreground shadow-[var(--shadow-card)]",
              )}
            >
              全部
            </button>
            {managedTags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedTag(active ? "" : tag)}
                  className={cn(
                    "shrink-0 h-8 px-3 rounded-[6px] text-[13px] cursor-pointer transition-colors",
                    active
                      ? "bg-[var(--pastel-mint)] text-foreground font-semibold ic-selected"
                      : "bg-card text-muted-foreground hover:text-foreground shadow-[var(--shadow-card)]",
                  )}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </search>

        {filtered.length === 0 ? (
          <div className="ic-card py-14 text-center">
            <p className="text-[14px] text-muted-foreground m-0">没有找到对应的菜。</p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setKw("");
                setSelectedTag("");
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
              const bowls = countPrepBowls(r.ingredientBowls);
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
                        "text-[15.5px] font-semibold leading-snug truncate",
                        selected ? "text-primary" : "text-foreground",
                      )}
                    >
                      {r.title}
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[12px] text-muted-foreground tabular-nums min-w-0">
                      {bowls > 0 ? (
                        <BowlGlyphs count={bowls} className="text-primary shrink-0" />
                      ) : (
                        <span className="shrink-0">只用调料</span>
                      )}
                      {r.tags.length > 0 && (
                        <span className="truncate">{r.tags.slice(0, 2).join(" · ")}</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const status = await toggleDishInActiveEvent(r.id, "主理人");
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
      </div>

      {/* Fixed Bottom Confirm Bar */}
      <div className="fixed bottom-0 left-0 md:left-[68px] right-0 z-30 bg-card/95 backdrop-blur-sm border-t border-border safe-bottom-bar">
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
