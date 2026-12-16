import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Plus, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { apiRepository, resolveMediaUrl } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";
import { ContourDrawing } from "@/components/contour/ContourDrawing";
import { Bowl, BowlGlyphs, isSeasoningBatch } from "@/components/kitchen/Bowls";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMealDate } from "@/core/kitchen/formatDate";
import { countPrepBowls } from "@/core/kitchen/parser";
import { cn } from "@/lib/utils";
import { toast } from "@/stores/toastStore";
import type { MealEvent, OrderedDish, Recipe } from "@/types/kitchen";

export function InvitePage() {
  const [searchParams] = useSearchParams();
  const eventId = searchParams.get("eventId") || searchParams.get("event") || "";
  const token = searchParams.get("token") || "";

  const initialNick = storage.getInviteNickname();

  const [loading, setLoading] = useState(Boolean(token));
  const [errorMsg, setErrorMsg] = useState(
    token ? "" : "链接缺少邀约口令，请联系主理人获取完整的点菜链接",
  );
  const [event, setEvent] = useState<MealEvent | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [taboos, setTaboos] = useState<string[]>([]);

  const [nickname, setNickname] = useState(initialNick);
  const [nicknameModalOpen, setNicknameModalOpen] = useState(!initialNick && Boolean(token));
  const [selectedTag, setSelectedTag] = useState("");
  const [keyword, setKeyword] = useState("");
  const [previewRecipe, setPreviewRecipe] = useState<Recipe | null>(null);

  const [tabooInput, setTabooInput] = useState("");
  const [tabooOpen, setTabooOpen] = useState(false);

  const loadInvite = useCallback(async () => {
    if (!token) {
      setErrorMsg("链接缺少邀约口令，请联系主理人获取完整的点菜链接");
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await apiRepository.enterInvite(token, eventId);
      if (!res.ok) {
        setErrorMsg(res.message || "该聚餐邀约链接已失效，请联系主理人获取最新链接");
        setLoading(false);
        return;
      }
      setEvent(res.event || null);
      setRecipes((res.recipes || []).filter((r) => !r.isDraft));
      setTags(res.tags || []);
      setTaboos(res.friendTaboos || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "该聚餐邀约链接已失效，请联系主理人获取最新链接",
      );
    } finally {
      setLoading(false);
    }
  }, [eventId, token]);

  useEffect(() => {
    void loadInvite();
  }, [loadInvite]);

  const orderedMap = useMemo(() => {
    const m = new Map<string, OrderedDish>();
    for (const d of event?.orderedDishes || []) {
      m.set(d.recipeId, d);
    }
    return m;
  }, [event]);

  const filteredRecipes = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return recipes.filter((r) => {
      if (selectedTag && !r.tags.includes(selectedTag)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) || r.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [recipes, selectedTag, keyword]);

  const isOrderedByMe = (dish?: OrderedDish) => {
    if (!dish || !nickname.trim()) return false;
    return dish.orderedBy
      .split("、")
      .map((s) => s.trim())
      .includes(nickname.trim());
  };

  const handleTapOrder = async (recipeId: string) => {
    if (event && event.status !== "open") return;
    if (!nickname.trim()) {
      setNicknameModalOpen(true);
      return;
    }
    try {
      const res = await apiRepository.mutateInviteOrder({
        eventId: event?.id || eventId || undefined,
        inviteToken: token,
        op: "orderOrSecond",
        recipeId,
        orderedBy: nickname.trim(),
      });
      if (!res.ok) {
        toast(res.message || "点菜失败", "error");
        return;
      }
      if (res.event) setEvent(res.event);
      toast("菜单已更新", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "点菜失败", "error");
    }
  };

  const handleSubmitTaboo = async () => {
    if (!tabooInput.trim()) return;
    const who = nickname.trim() || "好友";
    const rule =
      tabooInput.includes("：") || tabooInput.includes(":")
        ? tabooInput.trim()
        : `${who}：${tabooInput.trim()}`;
    try {
      const res = await apiRepository.addInviteTaboo({
        eventId: event?.id || eventId || undefined,
        inviteToken: token,
        tabooRule: rule,
      });
      if (!res.ok) {
        toast(res.message || "提交忌口失败", "error");
        return;
      }
      if (res.friendTaboos) setTaboos(res.friendTaboos);
      setTabooInput("");
      setTabooOpen(false);
      toast("主理人已经收到你的忌口", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "提交忌口失败", "error");
    }
  };

  const isOpen = !event || event.status === "open";

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 pb-16">
        {loading ? (
          <div className="py-24 text-center">
            <p className="text-[22px] font-semibold text-foreground m-0">Theo 私房厨房</p>
            <p className="text-[13.5px] text-muted-foreground mt-2">正在打开点菜菜单…</p>
          </div>
        ) : errorMsg ? (
          <div className="ic-card py-14 px-6 mt-8 text-center max-w-md mx-auto">
            <ShieldAlert className="w-10 h-10 text-[#C4483E] mx-auto mb-3" aria-hidden="true" />
            <h1 className="text-[20px] font-semibold text-foreground m-0 mb-2">
              这个点菜链接打不开
            </h1>
            <p className="text-[13.5px] text-muted-foreground m-0">{errorMsg}</p>
          </div>
        ) : (
          <>
            {/* Mint Hero Invitation Band */}
            <header className="ic-card overflow-hidden mb-5">
              <div className="bg-[var(--pastel-mint)] border-b border-[var(--pastel-mint-edge)] px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12.5px] font-semibold text-primary">
                    Theo 私房厨房请你点菜
                  </span>
                  <button
                    type="button"
                    onClick={() => setNicknameModalOpen(true)}
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-[6px] bg-card text-foreground text-[13px] font-semibold shadow-[var(--shadow-card)] cursor-pointer hover:opacity-90"
                  >
                    {nickname ? `我是 ${nickname}` : "填昵称"}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 mt-2.5">
                  <div className="min-w-0">
                    <h1 className="text-[24px] sm:text-[28px] font-semibold leading-tight text-foreground m-0">
                      {event?.title || "好友点菜"}
                    </h1>
                    <p className="text-[13px] text-muted-foreground mt-1.5 mb-0 tabular-nums">
                      {event ? (
                        <>
                          {formatMealDate(event.mealDate)} {event.mealSlot}
                          <span className="mx-2 opacity-50">·</span>
                          {isOpen ? "正在点菜" : "主理人已截单，菜单不能再改"}
                        </>
                      ) : (
                        "选好直接点，立即同步给主理人"
                      )}
                    </p>
                  </div>
                  <ContourDrawing
                    variant="banquet"
                    onMintBand
                    className="hidden sm:block w-32 h-22 shrink-0"
                  />
                </div>
              </div>

              {event && event.orderedDishes.length > 0 && (
                <div className="px-5 py-3 bg-card">
                  <p className="text-[12px] text-muted-foreground m-0 mb-2 tabular-nums">
                    本场已经点了 {event.orderedDishes.length} 道
                  </p>
                  <ul className="list-none m-0 p-0 flex flex-wrap gap-1.5">
                    {event.orderedDishes.map((d) => {
                      const r = recipes.find((item) => item.id === d.recipeId);
                      return (
                        <li
                          key={d.recipeId}
                          className="inline-flex items-baseline gap-1.5 px-2.5 py-1 rounded-[6px] bg-muted text-foreground text-[13px]"
                        >
                          <span className="font-semibold">{r?.title || d.recipeId}</span>
                          <span className="text-[11.5px] text-muted-foreground">{d.orderedBy}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </header>

            {/* Search & Single-Row Category Filters */}
            <search className="block mb-4">
              <div className="flex items-center gap-2 mb-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="搜想吃的菜"
                    aria-label="搜索菜品"
                    className="w-full h-11 rounded-[8px] bg-card border border-border pl-10 pr-3 text-[14px] text-foreground placeholder:text-muted-foreground shadow-[var(--shadow-card)] focus:outline-none focus:border-primary"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setTabooOpen(true)}
                  className="h-11 shrink-0"
                >
                  <ShieldAlert className="w-4 h-4 text-[#C98223]" aria-hidden="true" />
                  报忌口
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => void loadInvite()}
                  aria-label="刷新菜单"
                  className="h-11 w-11 shrink-0"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                </Button>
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
                    "shrink-0 inline-flex items-center gap-1 h-8 px-3 rounded-[6px] text-[13px] cursor-pointer transition-colors",
                    !selectedTag
                      ? "bg-card text-foreground font-semibold ic-selected"
                      : "bg-card text-muted-foreground hover:text-foreground shadow-[var(--shadow-card)]",
                  )}
                >
                  全部 <span className="tabular-nums opacity-70">{recipes.length}</span>
                </button>
                {tags.map((t) => {
                  const active = selectedTag === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedTag(active ? "" : t)}
                      className={cn(
                        "shrink-0 h-8 px-3 rounded-[6px] text-[13px] cursor-pointer transition-colors",
                        active
                          ? "bg-[var(--pastel-mint)] text-foreground font-semibold ic-selected"
                          : "bg-card text-muted-foreground hover:text-foreground shadow-[var(--shadow-card)]",
                      )}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </search>

            {/* Dish Grid */}
            {filteredRecipes.length === 0 ? (
              <div className="ic-card py-12 text-center text-[13.5px] text-muted-foreground">
                没有找到这道菜，换个词试试。
              </div>
            ) : (
              <div className="recipes-grid-container">
                <div className="recipes-grid">
                  {filteredRecipes.map((r) => {
                    const dish = orderedMap.get(r.id);
                    const mine = isOrderedByMe(dish);
                    const bowls = countPrepBowls(r.ingredientBowls || []);
                    const coverSrc = resolveMediaUrl(r.coverImage);
                    return (
                      <article
                        key={r.id}
                        className={cn(
                          "ic-card flex flex-col overflow-hidden",
                          mine && "ic-selected",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewRecipe(r)}
                          className="text-left flex-1 flex flex-col cursor-pointer"
                        >
                          {coverSrc && (
                            <img
                              src={coverSrc}
                              alt=""
                              loading="lazy"
                              className="w-full aspect-[4/3] object-cover"
                            />
                          )}
                          <span className="block px-3.5 pt-3 pb-2.5 flex-1">
                            <h2 className="text-[16px] font-semibold leading-snug text-foreground m-0">
                              {r.title}
                            </h2>
                            <span className="flex items-center gap-2 mt-2 text-[12px] text-muted-foreground">
                              {bowls > 0 && <BowlGlyphs count={bowls} className="text-primary" />}
                              <span className="truncate">{r.tags.slice(0, 2).join(" · ")}</span>
                            </span>
                            {dish && (
                              <span className="block mt-1.5 text-[12px] text-primary font-semibold truncate">
                                已点：{dish.orderedBy}
                              </span>
                            )}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="px-2.5 pb-2.5">
                            <button
                              type="button"
                              onClick={() => void handleTapOrder(r.id)}
                              aria-pressed={mine}
                              className={cn(
                                "w-full h-9 rounded-[6px] text-[13px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors",
                                mine
                                  ? "bg-primary text-primary-foreground"
                                  : dish
                                    ? "bg-[var(--pastel-mint)] text-foreground hover:bg-primary hover:text-primary-foreground"
                                    : "bg-muted text-foreground hover:bg-primary hover:text-primary-foreground",
                              )}
                            >
                              {mine ? (
                                <>
                                  <Check className="w-4 h-4" aria-hidden="true" />
                                  <span>我点了</span>
                                </>
                              ) : dish ? (
                                <span>+1 附议</span>
                              ) : (
                                <>
                                  <Plus className="w-4 h-4" aria-hidden="true" />
                                  <span>点这道</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Nickname Dialog */}
      <Dialog open={nicknameModalOpen} onOpenChange={setNicknameModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>你是谁？</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!nickname.trim()) {
                toast("填一个昵称，主理人才知道是谁点的");
                return;
              }
              storage.setInviteNickname(nickname);
              setNicknameModalOpen(false);
            }}
            className="flex flex-col gap-3"
          >
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="你的昵称"
              aria-label="你的昵称"
              autoFocus
              className="w-full h-11 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground focus:outline-none focus:border-primary"
            />
            <Button type="submit" className="w-full h-11">
              开始点菜
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Taboo Report Dialog */}
      <Dialog open={tabooOpen} onOpenChange={setTabooOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>报忌口</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmitTaboo();
            }}
            className="flex flex-col gap-3"
          >
            <input
              type="text"
              value={tabooInput}
              onChange={(e) => setTabooInput(e.target.value)}
              placeholder="比如：不吃香菜、海鲜过敏"
              aria-label="你的忌口"
              autoFocus
              className="w-full h-11 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground focus:outline-none focus:border-primary"
            />
            {taboos.length > 0 && (
              <div>
                <p className="text-[12px] text-muted-foreground m-0 mb-1.5">大家已经报的</p>
                <div className="flex flex-wrap gap-1.5">
                  {taboos.map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-1 rounded-[6px] bg-[var(--pastel-cream)] text-foreground text-[12px]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <Button type="submit" className="w-full h-11">
              告诉主理人
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Recipe Preview Dialog */}
      <Dialog open={Boolean(previewRecipe)} onOpenChange={(open) => !open && setPreviewRecipe(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{previewRecipe?.title || ""}</DialogTitle>
          </DialogHeader>
          {previewRecipe && (
            <div className="flex flex-col gap-4">
              {previewRecipe.note && (
                <p className="m-0 pl-3 border-l-[3px] border-[#C98223] text-[13.5px] text-foreground">
                  {previewRecipe.note}
                </p>
              )}
              {previewRecipe.ingredientBowls.some((b) => !isSeasoningBatch(b)) && (
                <div className="grid grid-cols-2 gap-x-2.5 gap-y-3 items-start">
                  {previewRecipe.ingredientBowls
                    .filter((b) => !isSeasoningBatch(b))
                    .map((b) => (
                      <Bowl
                        key={b.id}
                        batch={b}
                        index={previewRecipe.ingredientBowls.indexOf(b)}
                      />
                    ))}
                </div>
              )}
              {isOpen && (
                <Button
                  type="button"
                  onClick={() => {
                    const rid = previewRecipe.id;
                    setPreviewRecipe(null);
                    void handleTapOrder(rid);
                  }}
                  className="w-full h-11"
                >
                  {isOrderedByMe(orderedMap.get(previewRecipe.id)) ? "不点这道了" : "就点这道"}
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default InvitePage;
