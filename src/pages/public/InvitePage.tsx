import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Check, Plus, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { apiRepository, ApiError } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";
import { ContourDrawing } from "@/components/contour/ContourDrawing";
import { RecipeCover } from "@/components/kitchen/RecipeCover";
import { RecipeCategoryBar } from "@/components/kitchen/RecipeCategoryBar";
import { MenuDishMeta } from "@/components/kitchen/MenuDishMeta";
import { OrderedDishList, OrderReview } from "@/components/kitchen/OrderReview";
import { RecipeSpice } from "@/components/kitchen/RecipeSpice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatOrderers, isHostName } from "@/core/kitchen/diners";
import { formatMealDate } from "@/core/kitchen/formatDate";
import { cn } from "@/lib/utils";
import { toast } from "@/stores/toastStore";
import type { InviteEvent, OrderedDish, InviteRecipe } from "@/types/kitchen";

export function InvitePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const eventId = searchParams.get("eventId") || "";
  const token = searchParams.get("token") || "";

  const savedNick = storage.getInviteNickname();
  const initialNick = isHostName(savedNick) || savedNick.includes("、") ? "" : savedNick;
  const completeLink = Boolean(token && eventId);

  const [loading, setLoading] = useState(completeLink);
  const [busy, setBusy] = useState(false);
  const [reviewFailed, setReviewFailed] = useState(false);
  const [errorMsg, setErrorMsg] = useState(
    completeLink ? "" : "请联系李娃获取完整的点菜链接",
  );
  const [event, setEvent] = useState<InviteEvent | null>(null);
  const [recipes, setRecipes] = useState<InviteRecipe[]>([]);
  const [tags, setTags] = useState<string[]>([]);

  const [nickname, setNickname] = useState(initialNick);
  const [nicknameModalOpen, setNicknameModalOpen] = useState(!initialNick && completeLink);
  const [selectedTag, setSelectedTag] = useState("");
  const [keyword, setKeyword] = useState("");
  const [previewRecipe, setPreviewRecipe] = useState<InviteRecipe | null>(null);

  const [tabooInput, setTabooInput] = useState("");
  const [tabooOpen, setTabooOpen] = useState(false);

  const loadInvite = useCallback(async (review = false) => {
    if (!token || !eventId) return;
    if (review) setBusy(true);
    else setLoading(true);
    setReviewFailed(false);
    setErrorMsg("");
    try {
      const res = await apiRepository.enterInvite(token, eventId);
      if (!res.ok) {
        setErrorMsg(res.message || "点菜链接已失效，请联系李娃获取新链接");
        return;
      }
      setEvent(res.event || null);
      setRecipes(res.recipes);
      setTags(res.tags || []);
      setSelectedTag(tag => res.tags?.includes(tag) ? tag : "");
      setPreviewRecipe(current => res.recipes.find(r => r.id === current?.id) ?? null);
    } catch (err) {
      if (review && !(err instanceof ApiError && err.status === 404)) {
        setReviewFailed(true);
        return;
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "点菜链接已失效，请联系李娃获取新链接",
      );
    } finally {
      setBusy(false);
      setLoading(false);
    }
  }, [eventId, token]);

  useEffect(() => {
    void loadInvite();
  }, [loadInvite]);

  const orderedMap = useMemo(() => {
    const m = new Map<string, OrderedDish>();
    for (const d of event?.orderedDishes || []) {
      m.set(d.recipeId, { ...d, orderedBy: formatOrderers(d.orderedBy) });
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
    return dish.orderedBy.split("、").includes(nickname);
  };

  const handleTapOrder = async (recipeId: string) => {
    if (busy || event?.status !== "open") return;
    if (!nickname.trim()) {
      setNicknameModalOpen(true);
      return;
    }
    setBusy(true);
    try {
      const res = await apiRepository.mutateInviteOrder({
        eventId,
        inviteToken: token,
        op: "orderOrSecond",
        recipeId,
        orderedBy: nickname.trim(),
      });
      if (res.event) setEvent(res.event);
      if (!res.ok) toast(res.message || "点菜失败", "error");
    } catch (err) {
      // A recipe can be hidden while a diner has the old menu open.
      if (err instanceof ApiError && [400, 404, 409].includes(err.status)) await loadInvite();
      toast(err instanceof Error ? err.message : "点菜失败", "error");
    } finally {
      setBusy(false);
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
        eventId,
        inviteToken: token,
        tabooRule: rule,
      });
      if (!res.ok) {
        toast(res.message || "提交忌口失败", "error");
        return;
      }
      setTabooInput("");
      setTabooOpen(false);
      toast("李娃已收到你的忌口", "success");
    } catch (err) {
      if (err instanceof ApiError && [404, 409].includes(err.status)) {
        setTabooOpen(false);
        await loadInvite();
      }
      toast(err instanceof Error ? err.message : "提交忌口失败", "error");
    }
  };

  const isOpen = event?.status === "open";
  // Each tap already syncs the dish. Finishing only changes this diner's view.
  const finished =
    event && event.orderedDishes.length > 0 &&
    location.state?.finishedEventId === event.id &&
    location.state?.diner === nickname.trim();

  const showOrderSummary = (show: boolean) => {
    navigate({ search: location.search }, {
      replace: true,
      state: show ? { finishedEventId: event?.id, diner: nickname.trim() } : null,
    });
    window.scrollTo(0, 0);
  };

  const addMore = () => {
    setKeyword("");
    setSelectedTag("");
    if (finished) showOrderSummary(false);
    else window.scrollTo(0, 0);
  };

  const previewIngredients = previewRecipe?.ingredientNames.join("、");

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))]">
        {loading ? (
          <div className="py-24 text-center">
            <p className="text-[22px] font-semibold text-foreground m-0">李娃私厨</p>
            <p className="text-[13.5px] text-muted-foreground mt-2">正在打开点菜菜单…</p>
          </div>
        ) : errorMsg ? (
          <div className="ic-card py-14 px-6 mt-8 text-center max-w-md mx-auto">
            <ShieldAlert className="w-10 h-10 text-destructive mx-auto mb-3" aria-hidden="true" />
            <h1 className="text-[20px] font-semibold text-foreground m-0 mb-2">
              这个点菜链接打不开
            </h1>
            <p className="text-[13.5px] text-muted-foreground m-0">{errorMsg}</p>
          </div>
        ) : (
          <>
            {/* Mint Hero Invitation Band */}
            <header className="ic-card overflow-hidden mb-5">
              <div className="meal-header bg-[var(--pastel-mint)] border-b border-[var(--pastel-mint-edge)] px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12.5px] font-semibold text-primary">
                    李娃请你点菜
                  </span>
                  {isOpen && (
                    <button
                      type="button"
                      onClick={() => setNicknameModalOpen(true)}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-[6px] bg-card text-foreground text-[13px] font-semibold shadow-[var(--shadow-card)] cursor-pointer hover:opacity-90"
                    >
                      {nickname ? `我是 ${nickname}` : "填昵称"}
                    </button>
                  )}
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
                          {!isOpen ? "李娃已截单，菜单不能再改" : finished ? "截单前可加菜" : "正在点菜"}
                        </>
                      ) : (
                        "选好直接点，立即同步给李娃"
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
            </header>

            {finished ? (
              <section className="ic-card px-5" aria-label="已点菜单">
                <div className="flex items-center gap-2 border-b border-border py-3">
                  <Check className="size-5 text-primary" aria-hidden="true" />
                  <h2 className="m-0 text-[18px] font-semibold">已完成点餐</h2>
                  <span className="ml-auto text-muted-foreground tabular-nums">共 {event.orderedDishes.length} 道</span>
                  <Button type="button" variant="ghost" size="icon" onClick={() => void loadInvite()} aria-label="刷新菜单">
                    <RefreshCw className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <OrderedDishList dishes={event.orderedDishes} recipes={recipes} />
                {isOpen && (
                  <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card safe-bottom-bar">
                    <div className="mx-auto max-w-lg px-2 pt-2.5 pb-0.5">
                      <Button type="button" size="slab" onClick={addMore}>
                        <Plus className="size-5" aria-hidden="true" />
                        加菜
                      </Button>
                    </div>
                  </div>
                )}
              </section>
            ) : (
              <>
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
                    {isOpen && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setTabooOpen(true)}
                        className="h-11 shrink-0"
                      >
                        <ShieldAlert className="w-4 h-4 text-[#C98223]" aria-hidden="true" />
                        报忌口
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      onClick={() => void loadInvite()}
                      aria-label="刷新菜单"
                      className="h-11 w-11 shrink-0"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    </Button>
                  </div>

                  <RecipeCategoryBar>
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
                  </RecipeCategoryBar>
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
                              {r.coverImage && (
                                <RecipeCover
                                  src={r.coverImage}
                                  invite={{ eventId, token }}
                                  alt=""
                                  loading="lazy"
                                  className="w-full aspect-[4/3] object-cover"
                                />
                              )}
                              <span className="block w-full px-3.5 pt-3 pb-2.5 flex-1">
                                <h2 className="text-[16px] font-semibold leading-snug text-foreground m-0">
                                  {r.title}
                                </h2>
                                <MenuDishMeta recipe={r} />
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
                                  disabled={busy}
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
                <OrderReview
                  event={event}
                  recipes={recipes}
                  busy={busy}
                  reviewFailed={reviewFailed}
                  onReview={() => void loadInvite(true)}
                  onAdd={addMore}
                  onConfirm={() => showOrderSummary(true)}
                />
              </>
            )}
          </>
        )}
      </div>

      {/* Nickname Dialog */}
      <Dialog open={nicknameModalOpen && isOpen && !errorMsg && !loading} onOpenChange={setNicknameModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>你是谁？</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get("nickname") || "").trim();
              if (!name) {
                toast("填个昵称，方便李娃知道是谁点的");
                return;
              }
              if (name.includes("、") || isHostName(name)) {
                toast(name.includes("、") ? "昵称里不能用顿号" : "这个昵称已保留，请换一个");
                return;
              }
              setNickname(name);
              storage.setInviteNickname(name);
              setNicknameModalOpen(false);
            }}
            className="flex flex-col gap-3"
          >
            <input
              type="text"
              maxLength={32}
              name="nickname"
              defaultValue={nickname}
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
              maxLength={160}
              value={tabooInput}
              onChange={(e) => setTabooInput(e.target.value)}
              placeholder="比如：不吃香菜、海鲜过敏"
              aria-label="你的忌口"
              autoFocus
              className="w-full h-11 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground focus:outline-none focus:border-primary"
            />
            <p className="text-[12.5px] text-muted-foreground m-0">仅李娃可查看本场忌口。</p>
            <Button type="submit" className="w-full h-11">
              告诉李娃
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Recipe Preview Dialog */}
      <Dialog open={Boolean(previewRecipe)} onOpenChange={(open) => !open && setPreviewRecipe(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              {previewRecipe?.title}
              <RecipeSpice level={previewRecipe?.spiceLevel} />
            </DialogTitle>
          </DialogHeader>
          {previewRecipe && (
            <div className="flex flex-col gap-4">
              {previewIngredients && (
                <p className="m-0 text-[13.5px] leading-relaxed">
                  <span className="mr-2 font-semibold">用料</span>
                  {previewIngredients}
                </p>
              )}
              {isOpen && (
                <Button
                  type="button"
                  disabled={busy}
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
