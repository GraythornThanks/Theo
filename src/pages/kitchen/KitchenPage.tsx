import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Check,
  ChevronDown,
  Copy,
  Flame,
  Minus,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Refrigerator,
  Snowflake,
  Trash2,
  X,
} from "lucide-react";
import { copyText } from "@/adapters/device";
import { ContourDrawing } from "@/components/contour/ContourDrawing";
import { QuickPickComboInput } from "@/components/kitchen/QuickPickComboInput";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScreenTitle } from "@/components/ui/screen-title";
import { SegmentedControl } from "@/components/ui/segmented";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useKitchenStore } from "@/stores/kitchenStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";
import type { ShoppingItem, StorageZone } from "@/types/kitchen";

const ZONES: StorageZone[] = ["冷藏", "冷冻", "常温"];

const ZONE_META: Record<
  StorageZone,
  { icon: typeof Refrigerator; tileBg: string; topRule: string }
> = {
  冷藏: {
    icon: Refrigerator,
    tileBg: "bg-[var(--pastel-ice)]",
    topRule: "border-t-[var(--pastel-ice-edge)]",
  },
  冷冻: {
    icon: Snowflake,
    tileBg: "bg-[var(--pastel-lavender)]",
    topRule: "border-t-[var(--pastel-lavender-edge)]",
  },
  常温: {
    icon: Package,
    tileBg: "bg-[var(--pastel-cream)]",
    topRule: "border-t-[var(--pastel-cream-edge)]",
  },
};

export function KitchenPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: "shopping" | "fridge" =
    searchParams.get("tab") === "fridge" ? "fridge" : "shopping";

  const setTab = (next: "shopping" | "fridge") => {
    const sp = new URLSearchParams(searchParams);
    sp.set("tab", next);
    setSearchParams(sp, { replace: true });
  };

  const recipes = useRecipeStore((s) => s.recipes);
  const activeEvent = useKitchenStore((s) => s.getActiveEvent());
  const shoppingItems = useKitchenStore((s) => s.shoppingItems);
  const aisleCategories = useKitchenStore((s) => s.aisleCategories);
  const ingredientZoneMap = useKitchenStore((s) => s.ingredientZoneMap);
  const quickMiscItems = useKitchenStore((s) => s.quickMiscItems);
  const fridgeItems = useKitchenStore((s) => s.fridgeItems);
  const pantryStaples = useKitchenStore((s) => s.pantryStaples);
  const quickFridgePicks = useKitchenStore((s) => s.quickFridgePicks);
  const getGroupedShopping = useKitchenStore((s) => s.getGroupedShopping);
  const getFridgeMatches = useKitchenStore((s) => s.getFridgeMatches);

  const groupedShopping = useMemo(
    () => getGroupedShopping(),
    [getGroupedShopping, shoppingItems, aisleCategories, ingredientZoneMap],
  );
  const fridgeMatches = useMemo(
    () => getFridgeMatches(),
    [getFridgeMatches, recipes, fridgeItems, pantryStaples],
  );

  const rebuildShoppingFromEvent = useKitchenStore((s) => s.rebuildShoppingFromEvent);
  const addManualShoppingItem = useKitchenStore((s) => s.addManualShoppingItem);
  const addMissingIngredientsToShopping = useKitchenStore((s) => s.addMissingIngredientsToShopping);
  const toggleShoppingCheck = useKitchenStore((s) => s.toggleShoppingCheck);
  const adjustShoppingItemAmount = useKitchenStore((s) => s.adjustShoppingItemAmount);
  const updateShoppingItem = useKitchenStore((s) => s.updateShoppingItem);
  const removeShoppingItem = useKitchenStore((s) => s.removeShoppingItem);
  const clearShoppingCategory = useKitchenStore((s) => s.clearShoppingCategory);
  const promoteStapleToBuy = useKitchenStore((s) => s.promoteStapleToBuy);
  const demoteToStaple = useKitchenStore((s) => s.demoteToStaple);
  const clearCheckedShoppingItems = useKitchenStore((s) => s.clearCheckedShoppingItems);
  const restockCheckedToFridge = useKitchenStore((s) => s.restockCheckedToFridge);
  const buildShoppingShareText = useKitchenStore((s) => s.buildShoppingShareText);
  const setIngredientZone = useKitchenStore((s) => s.setIngredientZone);

  const addQuickMiscOption = useKitchenStore((s) => s.addQuickMiscOption);
  const removeQuickMiscOption = useKitchenStore((s) => s.removeQuickMiscOption);

  const addQuickFridgeItem = useKitchenStore((s) => s.addQuickFridgeItem);
  const toggleQuickFridgeChip = useKitchenStore((s) => s.toggleQuickFridgeChip);
  const toggleFridgeUrgent = useKitchenStore((s) => s.toggleFridgeUrgent);
  const updateFridgeItemMeta = useKitchenStore((s) => s.updateFridgeItemMeta);
  const removeFridgeItem = useKitchenStore((s) => s.removeFridgeItem);

  const addQuickFridgePick = useKitchenStore((s) => s.addQuickFridgePick);
  const removeQuickFridgePick = useKitchenStore((s) => s.removeQuickFridgePick);
  const addPantryStaple = useKitchenStore((s) => s.addPantryStaple);
  const removePantryStaple = useKitchenStore((s) => s.removePantryStaple);
  const addAisleCategory = useKitchenStore((s) => s.addAisleCategory);
  const removeAisleCategory = useKitchenStore((s) => s.removeAisleCategory);
  const removeIngredientZone = useKitchenStore((s) => s.removeIngredientZone);

  const [miscInput, setMiscInput] = useState("");
  const [showStaples, setShowStaples] = useState(false);
  const [shelfSheetOpen, setShelfSheetOpen] = useState(false);
  const [showOtherStaples, setShowOtherStaples] = useState(false);
  const [editingStaples, setEditingStaples] = useState(false);
  const [newStaple, setNewStaple] = useState("");
  const [aisleDialogOpen, setAisleDialogOpen] = useState(false);
  const [newAisle, setNewAisle] = useState("");
  const [showZoneBindForm, setShowZoneBindForm] = useState(false);
  const [zoneIngName, setZoneIngName] = useState("");
  const [zoneTarget, setZoneTarget] = useState(aisleCategories[0] || "蔬果区");
  const [editingShopItem, setEditingShopItem] = useState<ShoppingItem | null>(null);
  const [editItemAmount, setEditItemAmount] = useState("");
  const [editItemZone, setEditItemZone] = useState("");
  const [restocking, setRestocking] = useState(false);

  const [selectedZone, setSelectedZone] = useState<StorageZone>("冷藏");
  const [fridgeInput, setFridgeInput] = useState("");

  const activeShoppingCount = shoppingItems.filter((i) => !i.isStaple && !i.checked).length;
  const checkedShoppingCount = shoppingItems.filter((i) => !i.isStaple && i.checked).length;
  const stapleItems = useMemo(() => shoppingItems.filter((i) => i.isStaple), [shoppingItems]);
  const shopItemByName = useMemo(
    () => new Map(shoppingItems.map((i) => [i.standardName, i])),
    [shoppingItems],
  );
  const activeBuyNameSet = useMemo(
    () => new Set(shoppingItems.filter((i) => !i.isStaple).map((i) => i.standardName)),
    [shoppingItems],
  );

  const shelfStapleNames = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const name of pantryStaples) {
      if (!seen.has(name)) {
        seen.add(name);
        out.push(name);
      }
    }
    for (const item of stapleItems) {
      if (!seen.has(item.standardName)) {
        seen.add(item.standardName);
        out.push(item.standardName);
      }
    }
    return out;
  }, [pantryStaples, stapleItems]);

  const fridgeNameSet = useMemo(
    () => new Set(fridgeItems.map((f) => f.standardName)),
    [fridgeItems],
  );

  const eventStapleUses = useMemo(() => {
    if (!activeEvent) return [];
    const shelfSet = new Set(shelfStapleNames);
    const dishUse = new Map<string, Set<string>>();
    for (const dish of activeEvent.orderedDishes) {
      const recipe = recipes.find((r) => r.id === dish.recipeId);
      if (!recipe) continue;
      const label =
        dish.portions !== undefined && dish.portions > 1
          ? `${recipe.title}×${dish.portions}`
          : recipe.title;
      for (const ing of recipe.ingredients) {
        if (!shelfSet.has(ing.standardName)) continue;
        const usedBy = dishUse.get(ing.standardName) || new Set<string>();
        usedBy.add(label);
        dishUse.set(ing.standardName, usedBy);
      }
    }
    return shelfStapleNames
      .filter((name) => dishUse.has(name))
      .map((name) => ({ name, dishes: Array.from(dishUse.get(name)!) }));
  }, [activeEvent, recipes, shelfStapleNames]);

  const eventStapleNames = useMemo(
    () => new Set(eventStapleUses.map((u) => u.name)),
    [eventStapleUses],
  );
  const otherStapleNames = useMemo(
    () => shelfStapleNames.filter((name) => !eventStapleNames.has(name)),
    [shelfStapleNames, eventStapleNames],
  );
  const zoneEntries = useMemo(() => Object.entries(ingredientZoneMap), [ingredientZoneMap]);

  const staplesAutoExpandedRef = useRef(false);
  useEffect(() => {
    if (!staplesAutoExpandedRef.current && eventStapleUses.length > 0) {
      staplesAutoExpandedRef.current = true;
      setShowStaples(true);
    }
  }, [eventStapleUses.length]);

  const handleAddMisc = () => {
    if (!miscInput.trim()) return;
    addManualShoppingItem(miscInput);
    setMiscInput("");
  };

  const handleToggleStapleBuy = (name: string) => {
    const item = shopItemByName.get(name);
    if (!item) {
      addManualShoppingItem(name);
      toast(`已加入待买：${name}`, "success");
      return;
    }
    if (item.isStaple) {
      promoteStapleToBuy(item.id);
      toast(`已加入待买：${name}`, "success");
    } else if (item.isManual) {
      removeShoppingItem(item.id);
      toast(`已撤回：${name}`);
    } else {
      demoteToStaple(item.id);
      toast(`已撤回：${name}`);
    }
  };

  const handleToggleStaplesExpanded = () => {
    setShowStaples((v) => {
      if (v) {
        setEditingStaples(false);
        setShowOtherStaples(false);
      }
      return !v;
    });
  };

  const handleToggleEditingStaples = () => {
    setEditingStaples((v) => {
      if (!v) setShowStaples(true);
      else setShowOtherStaples(false);
      return !v;
    });
  };

  const handleRestock = async () => {
    if (restocking) return;
    setRestocking(true);
    try {
      const res = await restockCheckedToFridge();
      toast(
        `已入库 ${res.addedCount} 项到冰箱${
          res.skippedMisc > 0 ? `（跳过 ${res.skippedMisc} 项日用品）` : ""
        }`,
        "success",
      );
    } finally {
      setRestocking(false);
    }
  };

  const handleSaveShopEdit = async () => {
    if (!editingShopItem) return;
    updateShoppingItem(editingShopItem.id, {
      displayAmount: editItemAmount,
      category: editItemZone,
    });
    if (editItemZone && editItemZone !== editingShopItem.category) {
      await setIngredientZone(editingShopItem.standardName, editItemZone);
    }
    setEditingShopItem(null);
    toast("已更新并记住该食材分区", "success");
  };

  const seasoningShelfProps: PantryShelfProps = {
    eventUses: eventStapleUses,
    otherNames: otherStapleNames,
    expanded: showStaples,
    onToggleExpanded: handleToggleStaplesExpanded,
    editing: editingStaples,
    onToggleEditing: handleToggleEditingStaples,
    buyNameSet: activeBuyNameSet,
    onToggleBuy: handleToggleStapleBuy,
    pantryStaples,
    onRemoveStaple: (name) => void removePantryStaple(name),
    onAddStaple: (name) => void addPantryStaple(name),
    newStaple,
    onNewStapleChange: setNewStaple,
    showOther: showOtherStaples,
    onToggleOther: () => setShowOtherStaples((v) => !v),
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-28 md:pb-10">
      <div className="max-w-5xl mx-auto">
        {/* Masthead + URL-synced SegmentedControl */}
        <header className="flex items-center justify-between gap-3 mb-5">
          <ScreenTitle
            bold={tab === "shopping" ? "买菜" : "冰箱"}
            light={tab === "shopping" ? "清单" : "库存"}
          />
          <SegmentedControl
            ariaLabel="切换采购清单和冰箱库存"
            value={tab}
            onChange={setTab}
            options={[
              { value: "shopping", label: `清单 ${activeShoppingCount}` },
              { value: "fridge", label: `冰箱 ${fridgeItems.length}` },
            ]}
          />
        </header>

        {tab === "shopping" ? (
          <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-7 lg:items-start">
            {/* Right Tools Column */}
            <aside className="flex flex-col gap-3 lg:col-start-2 lg:row-start-1 lg:sticky lg:top-4">
              <QuickPickComboInput
                value={miscInput}
                onChange={setMiscInput}
                onSubmit={handleAddMisc}
                placeholder="随手添一样，比如葱"
                inputAriaLabel="添加一项到清单"
                submitLabel="添加"
                submitAriaLabel="添加到清单"
                dropdownLabel="展开常买选项"
                panelTitle="常买的东西"
                options={quickMiscItems}
                onPickOption={(item) => {
                  addManualShoppingItem(item);
                  toast(`已添加：${item}`);
                }}
                onAddOption={(name) => addQuickMiscOption(name)}
                onRemoveOption={(name) => removeQuickMiscOption(name)}
                newOptionPlaceholder="新增常买的东西"
              />

              {/* Desktop inline Pantry Shelf */}
              <div className="hidden lg:block ic-card p-3.5">
                <PantryShelf {...seasoningShelfProps} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeEvent && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      rebuildShoppingFromEvent(activeEvent.id);
                      toast(`已按「${activeEvent.title}」重算清单`, "success");
                    }}
                    title={`按「${activeEvent.title}」的菜重新算一遍`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>从聚餐重算</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const ok = await copyText(buildShoppingShareText());
                    toast(
                      ok ? "清单已复制，可发微信" : "复制失败，请手动复制",
                      ok ? "success" : "error",
                    );
                  }}
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>复制清单</span>
                </Button>
              </div>
            </aside>

            {/* Left Shopping List */}
            <div className="flex flex-col gap-5 lg:col-start-1 lg:row-start-1 min-w-0">
              {groupedShopping.length === 0 ? (
                <div className="ic-card py-12 px-6 text-center flex flex-col items-center justify-center">
                  <ContourDrawing variant="fridge" className="w-40 h-28 mb-3" />
                  <p className="text-[17px] font-semibold text-foreground m-0">买菜清单是空的</p>
                  <p className="m-0 mt-1.5 max-w-xs text-[13.5px] text-muted-foreground">
                    在旁边随手添一样，或者按当前聚餐点的菜一键汇总。
                  </p>
                  {activeEvent && (
                    <Button
                      type="button"
                      onClick={() => {
                        rebuildShoppingFromEvent(activeEvent.id);
                        toast(`已按「${activeEvent.title}」重算清单`, "success");
                      }}
                      className="mt-4"
                    >
                      按聚餐算清单
                    </Button>
                  )}
                </div>
              ) : (
                <section aria-label="要买的东西" className="ic-card overflow-hidden">
                  {/* Checked Mint Action Bar */}
                  {checkedShoppingCount > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[var(--pastel-mint)] border-b border-[var(--pastel-mint-edge)]">
                      <p className="m-0 text-[13.5px] font-semibold text-foreground tabular-nums">
                        已勾选 {checkedShoppingCount} 样
                      </p>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => clearCheckedShoppingItems()}
                        >
                          清掉已买
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={restocking}
                          onClick={() => void handleRestock()}
                        >
                          <PackageCheck className="w-4 h-4" aria-hidden="true" />
                          <span className="tabular-nums">
                            {restocking ? "入库中…" : `已购入库 ${checkedShoppingCount}`}
                          </span>
                        </Button>
                      </div>
                    </div>
                  )}

                  {groupedShopping.map((group, gi) => (
                    <section key={group.category} className={gi > 0 ? "border-t border-border" : ""}>
                      <div className="flex items-center gap-1.5 px-4 pt-3 pb-1.5 bg-muted/30">
                        <h2 className="m-0 flex-1 text-[13px] font-semibold text-primary">
                          {group.category}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setAisleDialogOpen(true)}
                          aria-label={`编辑买菜分区 ${group.category}`}
                          title="编辑买菜分区"
                          className="grid place-items-center w-7 h-7 rounded-[6px] text-muted-foreground hover:text-primary hover:bg-muted cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const n = clearShoppingCategory(group.category);
                            toast(
                              n > 0 ? `已清空「${group.category}」${n} 项` : "该分区没有待买项",
                            );
                          }}
                          aria-label={`清空分区 ${group.category} 的待买项`}
                          title="一键清空这个分区的待买项"
                          className="grid place-items-center w-7 h-7 rounded-[6px] text-muted-foreground hover:text-[#C4483E] hover:bg-muted cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="text-[12px] text-muted-foreground tabular-nums ml-0.5">
                          {group.items.length} 样
                        </span>
                      </div>

                      <ul className="m-0 p-0 list-none divide-y divide-border/70">
                        {group.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center gap-1.5 pl-3 pr-2 sm:pr-3 py-1.5"
                          >
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                aria-pressed={item.checked}
                                onClick={() => toggleShoppingCheck(item.id)}
                                className="group flex items-center gap-2.5 w-full min-h-10 text-left cursor-pointer rounded-[6px]"
                              >
                                <span
                                  className={cn(
                                    "w-5 h-5 rounded-[4px] border-[1.5px] flex items-center justify-center shrink-0 transition-colors",
                                    item.checked
                                      ? "bg-primary border-primary text-primary-foreground"
                                      : "bg-card border-border group-hover:border-primary",
                                  )}
                                >
                                  {item.checked && (
                                    <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" />
                                  )}
                                </span>
                                <span
                                  className={cn(
                                    "min-w-0 text-[14.5px] font-semibold leading-snug",
                                    item.checked
                                      ? "line-through text-muted-foreground/75"
                                      : "text-foreground",
                                  )}
                                >
                                  {item.standardName}
                                </span>
                              </button>
                              {(item.sources.length > 0 || item.inFridgeHint) && (
                                <div className="-mt-1 pb-0.5 pl-[1.9rem] text-[12px] leading-snug truncate text-muted-foreground">
                                  {item.sources.length > 0 && (
                                    <span>{item.sources.join("、")}</span>
                                  )}
                                  {item.inFridgeHint && (
                                    <span className="ml-1.5 font-semibold text-primary">
                                      {item.inFridgeHint}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* 6px Quantity Stepper */}
                            <div
                              className={cn(
                                "flex items-center shrink-0 rounded-[6px] border border-border bg-background",
                                item.checked && "opacity-50",
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => adjustShoppingItemAmount(item.id, -1)}
                                aria-label={`${item.standardName} 减量`}
                                className="w-8 h-8 rounded-l-[5px] flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingShopItem(item);
                                  setEditItemAmount(item.displayAmount);
                                  setEditItemZone(group.category);
                                }}
                                title="改数量或分区"
                                className="min-w-10 max-w-[5.5rem] h-8 px-1.5 text-[13px] font-semibold tabular-nums text-foreground text-center truncate hover:text-primary cursor-pointer"
                              >
                                {item.displayAmount}
                              </button>
                              <button
                                type="button"
                                onClick={() => adjustShoppingItemAmount(item.id, 1)}
                                aria-label={`${item.standardName} 加量`}
                                className="w-8 h-8 rounded-r-[5px] flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeShoppingItem(item.id)}
                              aria-label={`从清单移除 ${item.standardName}`}
                              className="grid place-items-center w-8 h-8 rounded-[6px] shrink-0 text-muted-foreground hover:text-[#C4483E] hover:bg-muted cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </section>
              )}

              {/* Mobile: Pantry Shelf Sheet trigger */}
              <section className="lg:hidden ic-card px-4 py-1">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setShelfSheetOpen(true)}
                  className="w-full flex items-center justify-between gap-2 min-h-11 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="text-[14.5px] font-semibold text-foreground">家里的调料</span>
                    {eventStapleUses.length > 0 && (
                      <span className="text-[13px] font-semibold text-[#9B6211] dark:text-[#F4C46A] tabular-nums">
                        · 本次用到 {eventStapleUses.length}
                      </span>
                    )}
                  </span>
                  <ChevronDown className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                </button>
              </section>
            </div>
          </div>
        ) : (
          /* Fridge Tab */
          <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-7 lg:items-start">
            {/* Right Tools Column */}
            <aside className="flex flex-col gap-3 lg:col-start-2 lg:row-start-1 lg:sticky lg:top-4">
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-medium text-muted-foreground mr-0.5">放进</span>
                <div role="group" aria-label="放进哪一层" className="flex items-center gap-1.5">
                  {ZONES.map((z) => {
                    const active = selectedZone === z;
                    return (
                      <button
                        key={z}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedZone(z)}
                        className={cn(
                          "h-8 px-3 rounded-[6px] text-[13px] cursor-pointer transition-colors",
                          active
                            ? "bg-[var(--pastel-mint)] text-foreground font-semibold ic-selected"
                            : "bg-card text-muted-foreground hover:text-foreground shadow-[var(--shadow-card)]",
                        )}
                      >
                        {z}
                      </button>
                    );
                  })}
                </div>
              </div>

              <QuickPickComboInput
                value={fridgeInput}
                onChange={setFridgeInput}
                onSubmit={() => {
                  if (fridgeInput.trim()) {
                    addQuickFridgeItem(fridgeInput, selectedZone);
                    setFridgeInput("");
                  }
                }}
                placeholder={`放进${selectedZone}的食材，顿号分隔批量入库`}
                inputAriaLabel={`入库至${selectedZone}`}
                submitLabel="入库"
                submitAriaLabel="入库"
                dropdownLabel={`展开${selectedZone}常用食材`}
                panelTitle={`${selectedZone}常用食材`}
                options={quickFridgePicks[selectedZone] || []}
                isOptionActive={(name) => fridgeNameSet.has(name)}
                onPickOption={(name) => {
                  const action = toggleQuickFridgeChip(name, selectedZone);
                  toast(action === "added" ? `已入库：${name}` : `已消耗移除：${name}`);
                }}
                onAddOption={(name) => addQuickFridgePick(selectedZone, name)}
                onRemoveOption={(name) => removeQuickFridgePick(selectedZone, name)}
                newOptionPlaceholder={`新增${selectedZone}常用项`}
              />
            </aside>

            {/* Left 3 Compartments + Smart Matcher */}
            <div className="flex flex-col gap-7 lg:col-start-1 lg:row-start-1 min-w-0">
              <div className="flex flex-col gap-3">
                {fridgeItems.length === 0 && (
                  <p className="m-0 text-[13.5px] text-muted-foreground">
                    冰箱还是空的。在旁边输入或点下拉常用项快速入库。
                  </p>
                )}

                {ZONES.map((z) => {
                  const items = fridgeItems.filter((f) => (f.zone || "冷藏") === z);
                  const meta = ZONE_META[z];
                  const ZoneIcon = meta.icon;
                  const nextZone = ZONES[(ZONES.indexOf(z) + 1) % ZONES.length];

                  return (
                    <section
                      key={z}
                      aria-label={z}
                      className={cn("ic-card overflow-hidden border-t-[3px]", meta.topRule)}
                    >
                      <div className="flex items-center justify-between gap-2 px-4 py-3">
                        <h2 className="m-0 flex items-center gap-2.5 text-[15px] font-semibold text-foreground">
                          <span
                            className={cn(
                              "w-7 h-7 ic-icon-tile flex items-center justify-center text-foreground",
                              meta.tileBg,
                            )}
                          >
                            <ZoneIcon className="w-4 h-4" aria-hidden="true" />
                          </span>
                          {z}
                        </h2>
                        <span className="text-[13px] text-muted-foreground tabular-nums">
                          {items.length > 0 ? `${items.length} 样` : "空着"}
                        </span>
                      </div>

                      {items.length > 0 && (
                        <ul className="m-0 p-0 list-none border-t border-border divide-y divide-border/70">
                          {items.map((item) => (
                            <li
                              key={item.id}
                              className={cn(
                                "flex items-center gap-2 pl-4 pr-2 sm:pr-3 py-2",
                                item.urgent && "bg-[var(--pastel-blush)]/65",
                              )}
                            >
                              <div className="min-w-0 flex-1 flex items-baseline gap-2 flex-wrap">
                                <span className="text-[14.5px] font-semibold text-foreground">
                                  {item.standardName}
                                </span>
                                {item.note && (
                                  <span className="text-[12px] text-muted-foreground">
                                    {item.note}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                aria-pressed={Boolean(item.urgent)}
                                onClick={() => toggleFridgeUrgent(item.id)}
                                aria-label="标记临期急吃"
                                title={item.urgent ? "取消临期标记" : "标记为临期，优先吃掉"}
                                className={cn(
                                  "inline-flex items-center gap-1 h-8 px-2.5 rounded-[6px] text-[12.5px] font-semibold border cursor-pointer shrink-0 transition-colors",
                                  item.urgent
                                    ? "bg-[#C4483E] border-[#C4483E] text-white"
                                    : "border-border bg-card text-muted-foreground hover:border-[#C4483E] hover:text-[#C4483E]",
                                )}
                              >
                                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>临期</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => updateFridgeItemMeta(item.id, { zone: nextZone })}
                                className="h-8 px-2.5 rounded-[6px] text-[12.5px] font-medium text-muted-foreground hover:text-primary hover:bg-muted cursor-pointer shrink-0"
                              >
                                挪到{nextZone}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeFridgeItem(item.id)}
                                aria-label={`${item.standardName} 用完了，移除`}
                                className="grid place-items-center w-8 h-8 rounded-[6px] shrink-0 text-muted-foreground hover:text-[#C4483E] hover:bg-muted cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>

              {/* Smart Recipe Recommendations */}
              <section>
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <h2 className="text-[15px] font-semibold text-foreground m-0">用冰箱里的能做</h2>
                  <span className="text-[13px] text-muted-foreground tabular-nums">
                    {fridgeMatches.length} 道
                  </span>
                </div>

                {fridgeMatches.length === 0 ? (
                  <div className="ic-card p-5 text-[13.5px] text-muted-foreground">
                    还配不出菜。往冰箱里多放几样主料，这里会自动列出能做的菜。
                  </div>
                ) : (
                  <ul className="ic-card m-0 p-0 list-none overflow-hidden divide-y divide-border">
                    {fridgeMatches.map((m) => (
                      <li
                        key={m.recipe.id}
                        className="px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4"
                      >
                        <div className="min-w-0 flex-1 flex flex-col gap-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => navigate(`/recipes/${m.recipe.id}`)}
                              className="text-[16px] font-semibold leading-snug text-left text-foreground hover:text-primary cursor-pointer"
                            >
                              {m.recipe.title}
                            </button>
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-[5px] text-[11.5px] font-semibold shrink-0",
                                m.status === "ready"
                                  ? "bg-[var(--pastel-mint)] text-foreground"
                                  : "bg-[var(--pastel-cream)] text-[#9B6211] dark:text-[#F4C46A]",
                              )}
                            >
                              {m.status === "ready" ? "现在就能做" : `缺 ${m.missingMain.length} 样`}
                            </span>
                            {m.usesExpiringSoon && (
                              <span className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-[#C4483E]">
                                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                                先吃临期的
                              </span>
                            )}
                          </div>
                          <p className="m-0 text-[13px] text-muted-foreground">
                            <span>有 {m.matchedMain.join("、")}</span>
                            {m.missingMain.length > 0 && (
                              <span className="text-[#9B6211] dark:text-[#F4C46A]">
                                ，还缺 {m.missingMain.join("、")}
                              </span>
                            )}
                          </p>
                        </div>

                        {m.missingMain.length > 0 && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              const added = addMissingIngredientsToShopping(
                                m.missingMain,
                                m.recipe.title,
                              );
                              toast(
                                `已将 ${added || m.missingMain.length} 项缺料加入买菜清单`,
                                "success",
                              );
                            }}
                            className="self-start sm:self-center shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>缺料加入清单</span>
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}
      </div>

      {/* Aisle Manager Dialog */}
      <Dialog
        open={aisleDialogOpen}
        onOpenChange={(open) => {
          setAisleDialogOpen(open);
          if (!open) setShowZoneBindForm(false);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>买菜分区</DialogTitle>
          </DialogHeader>

          <div className="flex flex-wrap gap-1.5">
            {aisleCategories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1 h-8 pl-2.5 pr-1.5 rounded-[6px] bg-muted text-[13px] font-medium text-foreground"
              >
                <span>{cat}</span>
                {aisleCategories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void removeAisleCategory(cat)}
                    aria-label={`删除分区 ${cat}`}
                    className="grid place-items-center w-5 h-5 rounded-[4px] text-muted-foreground hover:text-[#C4483E] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newAisle.trim()) {
                void addAisleCategory(newAisle);
                setNewAisle("");
              }
            }}
            className="flex gap-2 mt-2"
          >
            <input
              type="text"
              value={newAisle}
              onChange={(e) => setNewAisle(e.target.value)}
              placeholder="新分区名，如：冻品区"
              aria-label="新分区名"
              className="flex-1 min-w-0 h-10 rounded-[8px] border border-border bg-background px-3 text-[13.5px] text-foreground focus:outline-none focus:border-primary"
            />
            <Button type="submit" variant="secondary" aria-label="添加分区" className="shrink-0">
              <Plus className="w-4 h-4" aria-hidden="true" />
            </Button>
          </form>

          <div className="mt-4 pt-3.5 border-t border-border">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-semibold text-foreground tabular-nums">
                指定食材分区{zoneEntries.length > 0 ? `（${zoneEntries.length}）` : ""}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-expanded={showZoneBindForm}
                onClick={() => setShowZoneBindForm((v) => !v)}
              >
                {showZoneBindForm ? (
                  <>
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    收起
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    指定
                  </>
                )}
              </Button>
            </div>

            {showZoneBindForm && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!zoneIngName.trim()) return;
                  await setIngredientZone(zoneIngName, zoneTarget);
                  setZoneIngName("");
                  toast("已指定食材分区", "success");
                }}
                className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2 mt-3"
              >
                <input
                  type="text"
                  value={zoneIngName}
                  onChange={(e) => setZoneIngName(e.target.value)}
                  placeholder="食材名"
                  aria-label="食材名"
                  className="h-9 rounded-[6px] border border-border bg-background px-2.5 text-[13px] text-foreground focus:outline-none focus:border-primary"
                />
                <select
                  value={zoneTarget}
                  onChange={(e) => setZoneTarget(e.target.value)}
                  aria-label="选择目标分区"
                  className="h-9 rounded-[6px] border border-border bg-background px-2 text-[13px] text-foreground focus:outline-none focus:border-primary"
                >
                  {aisleCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <Button type="submit" variant="secondary" size="sm">
                  保存
                </Button>
              </form>
            )}

            {zoneEntries.length > 0 && (
              <ul className="list-none m-0 mt-2.5 p-0 border-t border-border divide-y divide-border">
                {zoneEntries.map(([ing, zone]) => (
                  <li key={ing} className="flex items-center gap-3 py-1.5">
                    <span className="flex-1 min-w-0 text-[13.5px] font-semibold text-foreground truncate">
                      {ing}
                    </span>
                    <span className="text-[12px] text-muted-foreground shrink-0">{zone}</span>
                    <button
                      type="button"
                      onClick={() => void removeIngredientZone(ing)}
                      aria-label={`解除 ${ing} 分区绑定`}
                      className="grid place-items-center w-7 h-7 rounded-[6px] shrink-0 text-muted-foreground hover:text-[#C4483E] cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Mobile Pantry Shelf Sheet */}
      <Sheet
        open={shelfSheetOpen}
        onOpenChange={(open) => {
          setShelfSheetOpen(open);
          if (!open) {
            setEditingStaples(false);
            setShowOtherStaples(false);
          }
        }}
      >
        <SheetContent side="right" className="p-5 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 mb-4">
            <SheetTitle className="text-[16px] font-semibold text-foreground m-0">
              家里的调料
            </SheetTitle>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={editingStaples}
                aria-label={editingStaples ? "完成增删调料" : "增删家里调料"}
                onClick={handleToggleEditingStaples}
                className={cn(
                  "grid place-items-center w-8 h-8 rounded-[6px] cursor-pointer",
                  editingStaples
                    ? "bg-[var(--pastel-mint)] text-foreground ic-selected"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted",
                )}
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="关闭"
                onClick={() => setShelfSheetOpen(false)}
                className="grid place-items-center w-8 h-8 rounded-[6px] text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          {editingStaples ? (
            <PantryEditForm {...seasoningShelfProps} />
          ) : (
            <PantryLayers {...seasoningShelfProps} />
          )}
        </SheetContent>
      </Sheet>

      {/* Edit Shopping Item Dialog */}
      <Dialog
        open={Boolean(editingShopItem)}
        onOpenChange={(open) => !open && setEditingShopItem(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>调整「{editingShopItem?.standardName || ""}」</DialogTitle>
          </DialogHeader>
          {editingShopItem && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="shop-edit-amount" className="text-[13px] font-semibold text-foreground">
                  买多少
                </label>
                <input
                  id="shop-edit-amount"
                  type="text"
                  value={editItemAmount}
                  onChange={(e) => setEditItemAmount(e.target.value)}
                  className="w-full h-10 rounded-[8px] border border-border bg-background px-3 text-[14px] tabular-nums text-foreground focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-col gap-2">
                <div>
                  <p className="m-0 text-[13px] font-semibold text-foreground">在哪个区买</p>
                  <p className="m-0 text-[12px] text-muted-foreground">
                    保存后，下次这样食材会自动归到这里。
                  </p>
                </div>
                <div role="group" aria-label="采购分区" className="flex flex-wrap gap-1.5">
                  {aisleCategories.map((cat) => {
                    const active = editItemZone === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setEditItemZone(cat)}
                        className={cn(
                          "h-8 px-3 rounded-[6px] text-[13px] cursor-pointer transition-colors",
                          active
                            ? "bg-[var(--pastel-mint)] text-foreground font-semibold ic-selected"
                            : "bg-muted text-foreground hover:bg-muted/80",
                        )}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    demoteToStaple(editingShopItem.id);
                    setEditingShopItem(null);
                    toast("已折叠为家中常备");
                  }}
                >
                  设为常备
                </Button>
                <Button type="button" onClick={() => void handleSaveShopEdit()} className="px-6">
                  保存
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface StapleUse {
  name: string;
  dishes: string[];
}

interface PantryShelfProps {
  eventUses: StapleUse[];
  otherNames: string[];
  expanded: boolean;
  onToggleExpanded: () => void;
  editing: boolean;
  onToggleEditing: () => void;
  buyNameSet: Set<string>;
  onToggleBuy: (name: string) => void;
  pantryStaples: string[];
  onRemoveStaple: (name: string) => void;
  onAddStaple: (name: string) => void;
  newStaple: string;
  onNewStapleChange: (value: string) => void;
  showOther: boolean;
  onToggleOther: () => void;
}

function StapleChip({
  name,
  added,
  onToggle,
}: {
  name: string;
  added: boolean;
  onToggle: (name: string) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={added}
      aria-label={added ? `撤回 ${name}` : `补买 ${name}`}
      onClick={() => onToggle(name)}
      className={cn(
        "shelf-item inline-flex items-center gap-1 font-medium cursor-pointer transition-colors",
        added ? "!bg-[var(--pastel-mint)] !text-foreground ic-selected" : "hover:opacity-85",
      )}
    >
      {added && <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />}
      <span>{name}</span>
    </button>
  );
}

function PantryLayers({
  eventUses,
  otherNames,
  buyNameSet,
  onToggleBuy,
  showOther,
  onToggleOther,
}: Pick<
  PantryShelfProps,
  "eventUses" | "otherNames" | "buyNameSet" | "onToggleBuy" | "showOther" | "onToggleOther"
>) {
  return (
    <div className="flex flex-col gap-3.5 pt-2">
      {eventUses.length > 0 && (
        <div>
          <p className="m-0 mb-1.5 text-[12.5px] font-semibold text-[#9B6211] dark:text-[#F4C46A]">
            这次要用 <span className="tabular-nums">· {eventUses.length}</span>
          </p>
          <div className="shelf">
            {eventUses.map((u) => (
              <StapleChip
                key={u.name}
                name={u.name}
                added={buyNameSet.has(u.name)}
                onToggle={onToggleBuy}
              />
            ))}
          </div>
        </div>
      )}
      {otherNames.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={showOther}
            onClick={onToggleOther}
            className="inline-flex items-center gap-1 h-7 text-[12.5px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <span>其他常备</span>
            <span className="tabular-nums">· {otherNames.length}</span>
            <ChevronDown
              className={cn("w-3.5 h-3.5 transition-transform", showOther && "rotate-180")}
              aria-hidden="true"
            />
          </button>
          {showOther && (
            <div className="shelf mt-1.5">
              {otherNames.map((name) => (
                <StapleChip
                  key={name}
                  name={name}
                  added={buyNameSet.has(name)}
                  onToggle={onToggleBuy}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PantryEditForm({
  pantryStaples,
  onRemoveStaple,
  onAddStaple,
  newStaple,
  onNewStapleChange,
}: Pick<
  PantryShelfProps,
  "pantryStaples" | "onRemoveStaple" | "onAddStaple" | "newStaple" | "onNewStapleChange"
>) {
  return (
    <div className="pt-2">
      <div className="shelf">
        {pantryStaples.map((name) => (
          <span key={name} className="shelf-item inline-flex items-center gap-0.5 !pr-1">
            <span>{name}</span>
            <button
              type="button"
              onClick={() => onRemoveStaple(name)}
              aria-label={`移除调料 ${name}`}
              className="grid place-items-center w-5 h-5 rounded-[4px] text-muted-foreground hover:text-[#C4483E] cursor-pointer"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </span>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (newStaple.trim()) {
            onAddStaple(newStaple);
            onNewStapleChange("");
          }
        }}
        className="flex gap-2 mt-3"
      >
        <input
          type="text"
          value={newStaple}
          onChange={(e) => onNewStapleChange(e.target.value)}
          placeholder="调料名，如：花椒"
          aria-label="新增家里调料"
          className="flex-1 min-w-0 h-9 rounded-[6px] border border-border bg-background px-2.5 text-[13px] text-foreground focus:outline-none focus:border-primary"
        />
        <Button type="submit" variant="secondary" size="sm" className="shrink-0">
          添加
        </Button>
      </form>
    </div>
  );
}

function PantryShelf(props: PantryShelfProps) {
  const { eventUses, expanded, onToggleExpanded, editing, onToggleEditing } = props;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={onToggleExpanded}
          className="flex items-center gap-1.5 text-left cursor-pointer"
        >
          <span className="text-[14px] font-semibold text-foreground">家里的调料</span>
          {eventUses.length > 0 && (
            <span className="text-[12.5px] font-semibold text-[#9B6211] dark:text-[#F4C46A] tabular-nums">
              · {eventUses.length}
            </span>
          )}
          <ChevronDown
            className={cn(
              "w-4 h-4 text-muted-foreground transition-transform",
              expanded && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          aria-pressed={editing}
          aria-label={editing ? "完成增删调料" : "增删家里调料"}
          title={editing ? "完成增删" : "增删调料"}
          onClick={onToggleEditing}
          className={cn(
            "grid place-items-center w-8 h-8 rounded-[6px] shrink-0 cursor-pointer transition-colors",
            editing
              ? "bg-[var(--pastel-mint)] text-foreground ic-selected"
              : "text-muted-foreground hover:text-foreground hover:bg-muted",
          )}
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      {expanded && (editing ? <PantryEditForm {...props} /> : <PantryLayers {...props} />)}
    </div>
  );
}

export default KitchenPage;
