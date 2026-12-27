import { beforeEach, describe, expect, it } from "vitest";
import { storage } from "@/adapters/storage";
import { previewShopping, withManualAmount } from "@/core/kitchen/shoppingPlan";
import { useKitchenStore } from "@/stores/kitchenStore";
import { useRecipeStore } from "@/stores/recipeStore";
import type { MealEvent, Recipe, ShoppingItem } from "@/types/kitchen";

function recipe(id: string, name: string, amount: number | null, unit: string): Recipe {
  return {
    id, title: id, tags: [], steps: [], ingredientBowls: [],
    ingredients: [{ standardName: name, rawName: name, amount, unit, role: "main", category: "肉禽蛋" }],
  };
}
const stew = recipe("炖牛肉", "牛肉", 500, "g");
const stirFry = recipe("炒牛肉", "牛肉", 0.2, "kg");
function event(...recipes: Recipe[]): MealEvent {
  return {
    id: "meal", title: "晚餐", status: "open", eventType: "gathering", mealDate: "2026-12-27",
    mealSlot: "晚餐", orderedDishes: recipes.map(r => ({ recipeId: r.id, orderedBy: "我", portions: 1 })),
  };
}
const state = { shoppingItems: [], fridgeItems: [], pantryStaples: [], ingredientZoneMap: {} };
const preview = (shoppingItems: ShoppingItem[], ...recipes: Recipe[]) =>
  previewShopping(event(...recipes), recipes, { ...state, shoppingItems });

describe("incremental shopping", () => {
  beforeEach(() => {
    storage.resetMemoryStorageForTests();
    useKitchenStore.getState().resetStore();
    useRecipeStore.getState().resetStore();
  });

  it("keeps checked receipts separate and suggests only the additional amount", () => {
    const receipt = { ...preview([], stew).next[0], checked: true };
    const result = preview([receipt], stew, stirFry);
    expect(result.changes).toHaveLength(1);
    expect(result.next).toContain(receipt);
    const topUp = result.next.find(r => !r.checked)!;
    expect(topUp.id).not.toBe(receipt.id);
    expect(topUp).toMatchObject({
      displayAmount: "200g", sources: ["炖牛肉", "炒牛肉"], plan: { demand: "700g", purchased: "500g" },
    });
    expect(preview(result.next, stew, stirFry).changes).toEqual([]);
    expect(preview(result.next, stew).next).toEqual([receipt]);
    expect(preview([receipt, { ...topUp, checked: true }], stew, stirFry).changes).toEqual([]);
    const other = previewShopping({ ...event(stew), id: "another" }, [stew], { ...state, shoppingItems: [receipt] });
    expect(other.next.find(r => !r.checked)?.displayAmount).toBe("500g");
  });

  it("deducts old note-only stock and known quantities without guessing incompatible units", () => {
    const eggs = recipe("蒸蛋", "鸡蛋", 6, "个");
    const sauce = recipe("调汁", "高汤", 0.5, "升");
    const recipes = [eggs, stew, sauce];
    const fridgeItems = [
      { id: "a", standardName: "鸡蛋", category: "肉禽蛋", note: "4个" },
      { id: "b", standardName: "牛肉", category: "肉禽蛋", quantity: 1, unit: "包" },
      { id: "c", standardName: "高汤", category: "冷藏", quantity: 500, unit: "ml" },
    ];
    const result = previewShopping(event(...recipes), recipes, { ...state, fridgeItems });
    expect(result.next.map(r => r.displayAmount)).toEqual(["2个", "500g"]);
    expect(result.next[1].inFridgeHint).toContain("1包（请核对用量）");
    expect(result.covered.map(r => r.standardName)).toEqual(["高汤"]);
    expect(fridgeItems[0].note).toBe("4个");
    const mixed = previewShopping(event(stew), [stew], {
      ...state, fridgeItems: [{ ...fridgeItems[1], note: "0.5斤 + 50克" }],
    });
    expect(mixed.next[0].displayAmount).toBe("200g");
  });

  it("keeps fractional weights precise in either order", () => {
    const steak = recipe("牛排", "牛肉", 0.25, "公斤");
    expect(preview([], steak, stew).next[0].displayAmount).toBe("750g");
    expect(preview([], stew, steak).next[0].displayAmount).toBe("750g");
  });

  it("keeps loose recipe amounts visible and matches generic but not specific starches", () => {
    const recipes = [stew, recipe("加肉", "牛肉", null, ""), recipe("挂糊", "淀粉", 1, "勺"),
      recipe("勾芡", "玉米淀粉", 2, "勺")];
    const result = previewShopping(event(...recipes), recipes, { ...state, pantryStaples: ["红薯淀粉"] });
    expect(result.next.find(r => r.standardName === "牛肉")?.displayAmount).toBe("500g + 适量");
    expect(result.covered.map(r => r.standardName)).toEqual(["淀粉"]);
    expect(result.next.find(r => r.standardName === "玉米淀粉")?.isStaple).toBe(false);
  });

  it("preserves extra quantities and explicit edits when the menu changes or is cleared", () => {
    const row = preview([], stew).next[0];
    const added = withManualAmount(row, "550g", true);
    const updated = preview([added], stew, stirFry);
    expect(updated.next[0]).toMatchObject({ displayAmount: "750g", plan: { extra: "50g" } });
    expect(preview(updated.next, stew, stirFry).changes).toHaveLength(0);
    const manual = preview(updated.next).next;
    expect(manual).toMatchObject([{ isManual: true, displayAmount: "50g", plan: null }]);
    expect(preview(manual, stew).next[0].displayAmount).toBe("550g");
    const exact = withManualAmount(row, "1包");
    expect(preview([exact], stew, stirFry).next[0].displayAmount).toBe("1包");
    expect(preview([exact]).next[0].displayAmount).toBe("1包");
  });

  it("restores just the affected rows on undo and refuses to undo a later purchase", () => {
    useRecipeStore.setState({ recipes: [stew] });
    useKitchenStore.setState({ events: [event(stew)], activeEventId: "meal" });
    const store = useKitchenStore.getState();
    const changes = store.rebuildShoppingFromEvent("meal");
    store.addManualShoppingItem("厨房纸 1包");
    expect(store.undoShoppingChanges(changes)).toBe(true);
    expect(useKitchenStore.getState().shoppingItems.map(r => r.standardName)).toEqual(["厨房纸"]);
    const again = store.rebuildShoppingFromEvent("meal");
    store.toggleShoppingCheck(again[0].after!.id);
    expect(store.undoShoppingChanges(again)).toBe(false);
    expect(useKitchenStore.getState().shoppingItems.some(r => r.checked)).toBe(true);
  });

  it("counts a purchase only once after moving it into the fridge", async () => {
    const row = { ...preview([], stew).next[0], checked: true };
    useKitchenStore.setState({ shoppingItems: [row] });
    await useKitchenStore.getState().putAwayShopping([row.id], { destination: "fridge" });
    const result = previewShopping(event(stew, stirFry), [stew, stirFry], useKitchenStore.getState());
    expect(result.next).toMatchObject([{ displayAmount: "200g", inFridgeHint: "冰箱已有 500g" }]);
  });
});
