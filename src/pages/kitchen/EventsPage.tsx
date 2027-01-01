import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Archive,
  CircleHelp,
  Copy,
  Link2,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Trash2,
  Unlock,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useShoppingPreview } from "@/components/kitchen/ShoppingPreview";
import { copyText } from "@/adapters/device";
import { ContourDrawing } from "@/components/contour/ContourDrawing";
import { MealDatePicker } from "@/components/kitchen/MealDatePicker";
import { RecipeSpice } from "@/components/kitchen/RecipeSpice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScreenTitle } from "@/components/ui/screen-title";
import { formatOrderers } from "@/core/kitchen/diners";
import { formatMealDate } from "@/core/kitchen/formatDate";
import type { TabooConflict } from "@/core/kitchen/taboo";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useKitchenStore, type ActiveEventTabooItem } from "@/stores/kitchenStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";

function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const tabooStyle = {
  confirmed: {
    icon: AlertTriangle, label: "忌口", heading: "道菜碰到了朋友的忌口",
    color: "text-[#B83B32] dark:text-[#F89C94]", background: "pastel-blush",
  },
  review: {
    icon: CircleHelp, label: "待确认", heading: "道菜需要确认用料",
    color: "text-[#90590C] dark:text-[#F4C46A]", background: "pastel-cream",
  },
};

function describeHit(hit: TabooConflict) {
  const names = hit.matchedItems.join("、");
  const explanation = {
    ingredient: `用料有${names}`,
    seasoning: `请核对${names}的配料`,
    category: `${names}归在水产区`,
    title: `菜名提到${names}`,
    tag: `分类标有${names}`,
  };
  return `${hit.person} · ${hit.term}${hit.sensitivity}（${explanation[hit.source]}）`;
}

function TabooNotice({ items, level }: { items: ActiveEventTabooItem[]; level: TabooConflict["level"] }) {
  const rows = items.map(item => ({
    ...item, hits: item.hits.filter(hit => hit.level === level),
  })).filter(item => item.hits.length);
  if (!rows.length) return null;

  const { icon: Icon, heading, color, background } = tabooStyle[level];
  return (
    <section
      role={level === "confirmed" ? "alert" : "status"}
      aria-label={level === "confirmed" ? "明确忌口" : "用料待确认"}
      className={cn("px-5 py-3.5 border-b", background, color)}
    >
      <p className="m-0 flex items-center gap-2 font-semibold text-[13.5px]">
        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
        {rows.length} {heading}
      </p>
      <ul className="list-none m-0 mt-1.5 p-0 pl-6 flex flex-col gap-1 text-[12.5px]">
        {rows.map(item => (
          <li key={item.recipeId} className="break-words">
            <strong>{item.recipeTitle}</strong>　{item.hits.map(describeHit).join("，")}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function EventsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const recipes = useRecipeStore((s) => s.recipes);
  const friendTaboos = useAuthStore((s) => s.friendTaboos);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const refreshSnapshot = useAuthStore((s) => s.refreshSnapshot);

  const events = useKitchenStore((s) => s.events);
  const activeEvent = useKitchenStore((s) => s.getActiveEvent());
  const getActiveEventTabooSummary = useKitchenStore((s) => s.getActiveEventTabooSummary);
  const selectEvent = useKitchenStore((s) => s.selectEvent);
  const createEvent = useKitchenStore((s) => s.createEvent);
  const setEventStatus = useKitchenStore((s) => s.setEventStatus);
  const cloneEventAsNew = useKitchenStore((s) => s.cloneEventAsNew);
  const deleteEvent = useKitchenStore((s) => s.deleteEvent);
  const adjustDishPortions = useKitchenStore((s) => s.adjustDishPortions);
  const updateDishOrderInfo = useKitchenStore((s) => s.updateDishOrderInfo);
  const removeDishFromEvent = useKitchenStore((s) => s.removeDishFromEvent);
  const shopping = useShoppingPreview(activeEvent, () => navigate("/kitchen?tab=shopping"));
  const shareEvent = useKitchenStore((s) => s.shareEvent);
  const revokeEventInvite = useKitchenStore((s) => s.revokeEventInvite);
  const [sharing, setSharing] = useState(false);
  const [manualCopy, setManualCopy] = useState("");

  useEffect(() => setManualCopy(""), [activeEvent?.id, activeEvent?.status]);

  const tabooSummary = useMemo(
    () => getActiveEventTabooSummary(),
    [getActiveEventTabooSummary, activeEvent, recipes, friendTaboos],
  );

  // Honor ?event=<id> deep-link
  useEffect(() => {
    const requestedId = searchParams.get("event");
    if (requestedId && events.some((e) => e.id === requestedId)) {
      if (activeEvent?.id !== requestedId) {
        void selectEvent(requestedId);
      }
      const next = new URLSearchParams(searchParams);
      next.delete("event");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, events, activeEvent?.id, selectEvent, setSearchParams]);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState(tomorrowIso());
  const [newGuests, setNewGuests] = useState(4);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [noteBase, setNoteBase] = useState("");
  const currentDish = activeEvent?.orderedDishes.find(dish => dish.recipeId === editingNoteId);
  const currentOrderers = currentDish ? formatOrderers(currentDish.orderedBy) : "";
  const noteVersion = JSON.stringify([activeEvent?.id, currentOrderers, currentDish?.note || ""]);
  const noteChanged = noteBase !== noteVersion || activeEvent?.status !== "open";
  const [noteDraft, setNoteDraft] = useState("");
  const [ordererDraft, setOrdererDraft] = useState("");

  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const ongoingEvents = useMemo(() => events.filter((e) => e.status !== "done"), [events]);
  const archivedEvents = useMemo(() => events.filter((e) => e.status === "done"), [events]);

  const handleCreate = async () => {
    if (!newTitle.trim()) {
      toast("给聚餐起个名字", "error");
      return;
    }
    await createEvent({ title: newTitle, mealDate: newDate, headcount: newGuests });
    setNewTitle("");
    setCreateOpen(false);
    toast("聚餐已新建，把点菜链接发到群里吧", "success");
  };

  const handleInvite = async (action: "link" | "text" | "revoke") => {
    if (!activeEvent || sharing) return;
    setSharing(true);
    setManualCopy("");
    try {
      if (action === "revoke") {
        await revokeEventInvite(activeEvent.id);
        toast("本场点菜链接已失效", "success");
        return;
      }
      const text = await shareEvent(activeEvent.id, action === "text");
      if (await copyText(text)) {
        toast(action === "text" ? "邀请文案和链接已复制" : "点菜链接已复制，发给本场好友即可", "success");
      } else {
        setManualCopy(text);
        toast("请手动复制下方内容");
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : "无法更新点菜链接，请稍后重试", "error");
    } finally {
      setSharing(false);
    }
  };

  const changeStatus = async (status: "open" | "locked" | "done") => {
    if (!activeEvent || sharing) return;
    setSharing(true);
    try {
      await setEventStatus(activeEvent.id, status);
    } catch (error) {
      toast(error instanceof Error ? error.message : "聚餐状态更新失败，请联网后重试", "error");
    } finally {
      setSharing(false);
    }
  };

  const handleGenerateShopping = () => {
    if (!activeEvent?.orderedDishes.length && !shopping.changed) return void toast("先给聚餐点几道菜");
    shopping.open();
  };

  const statusLabel = (st: string) =>
    st === "open" ? "点菜中" : st === "locked" ? "已截单" : "已归档";

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-28 md:pb-10">
      <div className="max-w-5xl mx-auto">
        <header className="flex items-center justify-between gap-2 mb-4">
          <ScreenTitle bold="聚餐" light="点菜" />
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() =>
                void refreshSnapshot("已拉取朋友们的最新点菜")
              }
              aria-label="刷新聚餐"
            >
              <RefreshCw
                className={cn(
                  "w-[18px] h-[18px]",
                  syncStatus === "syncing" && "animate-spin text-primary",
                )}
                aria-hidden="true"
              />
            </Button>
            {activeEvent && (
              <Button type="button" onClick={() => setCreateOpen(true)}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>新聚餐</span>
              </Button>
            )}
          </div>
        </header>

        {/* Single-row ongoing event strip */}
        {ongoingEvents.length > 1 && (
          <div
            role="group"
            aria-label="切换聚餐"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap mb-4 pb-0.5"
          >
            {ongoingEvents.map((evt) => {
              const active = activeEvent?.id === evt.id;
              return (
                <button
                  key={evt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void selectEvent(evt.id)}
                  className={cn(
                    "shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-[6px] text-[13px] cursor-pointer transition-colors",
                    active
                      ? "bg-[var(--pastel-mint)] text-foreground font-semibold ic-selected"
                      : "bg-card text-muted-foreground hover:text-foreground shadow-[var(--shadow-card)] font-medium",
                  )}
                >
                  <span>{evt.title}</span>
                  <span className="tabular-nums opacity-70">{evt.orderedDishes.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {!activeEvent ? (
          <div className="ic-card py-14 px-6 flex flex-col items-center justify-center text-center">
            <ContourDrawing variant="banquet" className="w-44 h-28 mb-3" />
            <p className="text-[18px] font-semibold text-foreground m-0">还没有聚餐</p>
            <p className="text-[13.5px] text-muted-foreground mt-1.5 mb-5 max-w-sm">
              建一场周末小聚，把点菜链接发到群里，大家一起选菜、附议和报忌口。
            </p>
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>新聚餐</span>
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Order Slip */}
            <article className="meal-ticket lg:col-span-8 ic-card overflow-hidden">
              {/* Mint Hero Band */}
              <header className="meal-header bg-[var(--pastel-mint)] border-b border-[var(--pastel-mint-edge)] px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-[22px] sm:text-[25px] font-semibold leading-tight text-foreground m-0 truncate">
                      {activeEvent.title}
                    </h2>
                    <span
                      className={cn(
                        "shrink-0 px-2 py-0.5 rounded-[5px] text-[11.5px] font-semibold",
                        activeEvent.status === "open"
                          ? "bg-card text-primary ic-selected"
                          : activeEvent.status === "locked"
                            ? "bg-[var(--pastel-cream)] text-[#9B6211] dark:text-[#FFD183]"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {statusLabel(activeEvent.status)}
                    </span>
                  </div>

                  <dl className="flex flex-wrap gap-x-5 gap-y-1 mt-3 mb-0 text-[13px] tabular-nums">
                    <div className="flex gap-1.5">
                      <dt className="text-muted-foreground">日期</dt>
                      <dd className="m-0 font-semibold text-foreground">
                        {formatMealDate(activeEvent.mealDate)} {activeEvent.mealSlot}
                      </dd>
                    </div>
                    <div className="flex gap-1.5">
                      <dt className="text-muted-foreground">人数</dt>
                      <dd className="m-0 font-semibold text-foreground">
                        {activeEvent.headcount || 4} 人
                      </dd>
                    </div>
                    <div className="flex gap-1.5">
                      <dt className="text-muted-foreground">已点</dt>
                      <dd className="m-0 font-semibold text-foreground">
                        {activeEvent.orderedDishes.length} 道
                      </dd>
                    </div>
                  </dl>
                </div>

                <ContourDrawing
                  variant="banquet"
                  onMintBand
                  className="meal-drawing hidden sm:block w-32 h-22 shrink-0"
                />
              </header>

              {!!activeEvent.guestTaboos?.length && (
                <section className="px-4 py-3 border-b border-border text-[13px]" aria-label="本场好友忌口">
                  <h3 className="m-0 mb-1 text-[13.5px] font-semibold">本场好友忌口</h3>
                  {activeEvent.guestTaboos.map((rule) => (
                    <p key={rule} className="m-0 break-words">{rule}</p>
                  ))}
                </section>
              )}

              <TabooNotice items={tabooSummary} level="confirmed" />
              <TabooNotice items={tabooSummary} level="review" />

              {/* Ordered Dishes */}
              <div className="px-5">
                <h3 className="sr-only">本场菜单（{activeEvent.orderedDishes.length}）</h3>
                {activeEvent.orderedDishes.length === 0 ? (
                  <p className="py-10 text-center text-[13.5px] text-muted-foreground m-0">
                    菜单还是空的。去菜本里选几道，或者先把点菜链接发到群里。
                  </p>
                ) : (
                  <ul className="list-none m-0 p-0 divide-y divide-border">
                    {activeEvent.orderedDishes.map((dish) => {
                      const recipe = recipeMap.get(dish.recipeId);
                      const orderers = formatOrderers(dish.orderedBy);
                      const conflict = tabooSummary.find((c) => c.recipeId === dish.recipeId);
                      const warning = conflict && tabooStyle[conflict.hits.some(h => h.level === "confirmed") ? "confirmed" : "review"];
                      const editable = activeEvent.status === "open";
                      return (
                        <li key={dish.recipeId} className="meal-row py-3.5 flex items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => navigate(`/recipes/${dish.recipeId}`)}
                                className={cn(
                                  "text-[16px] font-semibold leading-snug text-left cursor-pointer hover:text-primary",
                                  warning?.color ?? "text-foreground",
                                )}
                              >
                                {recipe?.title || dish.recipeId}
                              </button>
                              <RecipeSpice level={recipe?.spiceLevel} />
                              {warning && (
                                <span className={cn("inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[11px] font-semibold", warning.background, warning.color)}>
                                  <warning.icon className="w-3 h-3" aria-hidden="true" />
                                  {warning.label}
                                </span>
                              )}
                            </div>
                            <div className="text-[12.5px] text-muted-foreground mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                              <span>{orderers}点的</span>
                              {dish.note && (
                                <span className="text-foreground">“{dish.note}”</span>
                              )}
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteId(dish.recipeId);
                                    setNoteBase(JSON.stringify([activeEvent.id, orderers, dish.note || ""]));
                                    setOrdererDraft(orderers);
                                    setNoteDraft(dish.note || "");
                                  }}
                                  className="text-primary font-semibold cursor-pointer hover:underline"
                                >
                                  {dish.note ? "改备注" : "加备注"}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* 6px Portion Stepper */}
                          <div className="portion-stepper flex items-center shrink-0 rounded-[6px] border border-border bg-background">
                            <button
                              type="button"
                              disabled={!editable || (dish.portions || 1) <= 1}
                              onClick={() => void adjustDishPortions(dish.recipeId, -1)}
                              aria-label="减少份数"
                              className="w-8 h-8 rounded-l-[5px] flex items-center justify-center text-foreground disabled:opacity-30 cursor-pointer hover:bg-muted"
                            >
                              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <span
                              className="min-w-8 text-center text-[13.5px] font-semibold tabular-nums text-foreground"
                              aria-label={`${dish.portions || 1} 份`}
                            >
                              ×{dish.portions || 1}
                            </span>
                            <button
                              type="button"
                              disabled={!editable}
                              onClick={() => void adjustDishPortions(dish.recipeId, 1)}
                              aria-label="增加份数"
                              className="w-8 h-8 rounded-r-[5px] flex items-center justify-center text-foreground disabled:opacity-30 cursor-pointer hover:bg-muted"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          {editable && (
                            <button
                              type="button"
                              onClick={() => void removeDishFromEvent(dish.recipeId)}
                              aria-label={`移出菜单：${recipe?.title || ""}`}
                              className="grid place-items-center w-8 h-8 rounded-[6px] text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer"
                            >
                              <X className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Status Controls Footer */}
              <footer className="px-4 py-2.5 bg-muted/40 border-t border-border flex flex-wrap items-center gap-1.5">
                {activeEvent.status === "open" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={sharing}
                    onClick={() => void changeStatus("locked")}
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    截单
                  </Button>
                )}
                {activeEvent.status === "locked" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={sharing}
                    onClick={() => void changeStatus("open")}
                    className="text-primary"
                  >
                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                    重新开放点菜
                  </Button>
                )}
                {activeEvent.status !== "done" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={sharing}
                    onClick={() => void changeStatus("done")}
                  >
                    <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                    归档
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDeleteId(activeEvent.id)}
                  className="text-destructive hover:text-destructive ml-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  删除聚餐
                </Button>
              </footer>
            </article>

            {/* Sidebar Actions & Archives */}
            <aside className="lg:col-span-4 lg:sticky lg:top-4 flex flex-col gap-4">
              {activeEvent.eventType === "gathering" && activeEvent.status !== "done" && (
                <section className="ic-card p-4" aria-label="分享点菜链接">
                  <h2 className="text-[13.5px] font-semibold text-foreground m-0 mb-1">
                    邀请朋友一起点菜
                  </h2>
                  <p className="text-[12.5px] leading-relaxed text-muted-foreground m-0">
                    {activeEvent.status === "locked"
                      ? activeEvent.inviteActive ? "已截单，持链接的好友只能查看本场菜单。" : "已截单，重新开放点菜后可分享。"
                      : activeEvent.inviteActive ? "链接已生效。持链接的人无需登录即可参与本场点菜。" : "尚未分享。复制时会生成本场专属链接，好友无需登录。"}
                  </p>
                  {activeEvent.status === "open" && (
                    <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 mt-3">
                      <Button type="button" disabled={sharing} onClick={() => void handleInvite("link")}>
                        <Link2 className="w-4 h-4" aria-hidden="true" />
                        复制点菜链接
                      </Button>
                      <Button type="button" variant="secondary" disabled={sharing} onClick={() => void handleInvite("text")}>
                        <Copy className="w-4 h-4" aria-hidden="true" />
                        复制邀请文案
                      </Button>
                    </div>
                  )}
                  {manualCopy && (
                    <textarea
                      aria-label="手动复制点菜链接"
                      className="mt-2 w-full rounded-md border border-border bg-background p-2 text-[13px]"
                      value={manualCopy}
                      rows={4}
                      readOnly
                      onFocus={(e) => e.target.select()}
                    />
                  )}
                  {activeEvent.inviteActive && (
                    <Button type="button" variant="ghost" size="sm" className="mt-2 text-destructive"
                      disabled={sharing} onClick={() => void handleInvite("revoke")}>
                      撤销本场链接
                    </Button>
                  )}
                </section>
              )}

              <section className="ic-card p-4" aria-labelledby="next-heading">
                <h2 id="next-heading" className="text-[13.5px] font-semibold text-foreground m-0 mb-3">
                  接下来
                </h2>
                <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate("/events/match")}
                    disabled={activeEvent.status !== "open"}
                  >
                    <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
                    去选菜
                  </Button>
                  <Button type="button" onClick={handleGenerateShopping}>
                    <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
                    {shopping.changed ? `清单有 ${shopping.changed} 项变化` : "生成买菜清单"}
                  </Button>
                </div>
              </section>

              {archivedEvents.length > 0 && (
                <section className="ic-card p-4" aria-labelledby="archive-heading">
                  <h2
                    id="archive-heading"
                    className="text-[13.5px] font-semibold text-foreground m-0 mb-2 tabular-nums"
                  >
                    办过的聚餐（{archivedEvents.length}）
                  </h2>
                  <ul className="list-none m-0 p-0 divide-y divide-border">
                    {archivedEvents.map((evt) => (
                      <li key={evt.id} className="flex items-center justify-between gap-2 py-2.5">
                        <button
                          type="button"
                          onClick={() => void selectEvent(evt.id)}
                          className="text-left min-w-0 cursor-pointer"
                        >
                          <span className="block text-[13.5px] font-semibold text-foreground truncate hover:text-primary">
                            {evt.title}
                          </span>
                          <span className="block text-[12px] text-muted-foreground tabular-nums">
                            {formatMealDate(evt.mealDate)} · {evt.orderedDishes.length} 道菜
                          </span>
                        </button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void cloneEventAsNew(evt.id).then(() =>
                              toast("已按这桌菜新建聚餐", "success"),
                            )
                          }
                          className="shrink-0"
                        >
                          再办一次
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          </div>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      {shopping.dialog}
      <Dialog open={Boolean(confirmDeleteId)} onOpenChange={(open) => !open && setConfirmDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>删除这场聚餐？</DialogTitle>
            <DialogDescription>点过的菜和朋友的附议都会一起删除，无法恢复。</DialogDescription>
          </DialogHeader>
          <DialogFooter className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={() => setConfirmDeleteId(null)}>
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (confirmDeleteId) deleteEvent(confirmDeleteId);
                setConfirmDeleteId(null);
                toast("聚餐已删除");
              }}
            >
              删除聚餐
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Event Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>新聚餐</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate();
            }}
            className="flex flex-col gap-4"
          >
            <input
              id="new-event-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="比如：周六老同学小聚"
              aria-label="聚餐名称"
              autoFocus
              className="w-full h-11 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />

            <div className="flex items-center justify-between gap-3">
              <MealDatePicker value={newDate} onChange={setNewDate} />

              <div className="inline-flex items-center rounded-[6px] border border-border bg-background">
                <button
                  type="button"
                  onClick={() => setNewGuests((g) => Math.max(1, g - 1))}
                  aria-label="少一个人"
                  className="w-9 h-9 rounded-l-[5px] text-foreground flex items-center justify-center cursor-pointer hover:bg-muted"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span
                  className="text-[14px] font-semibold tabular-nums w-10 text-center"
                  aria-live="polite"
                >
                  {newGuests}人
                </span>
                <button
                  type="button"
                  onClick={() => setNewGuests((g) => Math.min(30, g + 1))}
                  aria-label="多一个人"
                  className="w-9 h-9 rounded-r-[5px] text-foreground flex items-center justify-center cursor-pointer hover:bg-muted"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full h-11">
              新建聚餐
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dish Note Dialog */}
      <Dialog open={Boolean(editingNoteId)} onOpenChange={(open) => !open && setEditingNoteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>点菜备注</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editingNoteId && !noteChanged) {
                void updateDishOrderInfo(editingNoteId, {
                  orderedBy: ordererDraft,
                  note: noteDraft,
                });
                setEditingNoteId(null);
                toast("备注已保存", "success");
              }
            }}
            className="flex flex-col gap-3"
          >
            <input
              type="text"
              value={ordererDraft}
              onChange={(e) => setOrdererDraft(e.target.value)}
              placeholder="谁点的"
              aria-label="点菜人"
              className="w-full h-10 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground focus:outline-none focus:border-primary"
            />
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="口味要求，比如少辣"
              aria-label="备注"
              autoFocus
              className="w-full h-10 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground focus:outline-none focus:border-primary"
            />
            {noteChanged && (
              <div role="alert" className="text-sm text-destructive">
                这道菜或聚餐已有变化，已保留输入。
                {currentDish && activeEvent?.status === "open" && (
                  <Button type="button" variant="outline" size="sm" onClick={() => {
                    setNoteBase(noteVersion);
                    setOrdererDraft(currentOrderers);
                    setNoteDraft(currentDish.note || "");
                  }}>载入最新备注</Button>
                )}
              </div>
            )}
            <Button disabled={noteChanged} type="submit" className="w-full h-10">
              保存备注
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default EventsPage;
