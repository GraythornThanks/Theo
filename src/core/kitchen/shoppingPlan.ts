import type { FridgeItem, MealEvent, Recipe, ShoppingItem, ShoppingPlan } from "@/types/kitchen";
import { aggregateShoppingList, convertAmount } from "./aggregator";
import { shoppingAmount } from "./putAway";

export interface ShoppingChange {
  before: ShoppingItem | null;
  after: ShoppingItem | null;
}

export interface ShoppingPreview {
  event: MealEvent;
  next: ShoppingItem[];
  changes: ShoppingChange[];
  covered: ShoppingItem[];
}

type Inputs = {
  shoppingItems: ShoppingItem[];
  fridgeItems: FridgeItem[];
  pantryStaples: string[];
  ingredientZoneMap: Record<string, string>;
};

const round = (value: number) => Number(value.toFixed(6));

// Earlier stock entries kept quantities in the note. Restocking in another
// unit can produce a sum (e.g. "1斤 + 50g"). Only deduct what can be measured.
function stockAmounts(row: FridgeItem, unit: string) {
  const parts = (row.note ?? "").split("+").map(value => shoppingAmount(value.trim()));
  if (parts.some(part => part.totalAmount != null)) {
    return parts.map(part => convertAmount(part.totalAmount, part.unit, unit));
  }
  return [convertAmount(row.quantity, row.unit ?? "", unit)];
}

function manualPart(row: ShoppingItem) {
  if (row.plan?.override) return row.displayAmount;
  return row.plan?.extra ?? (!row.plan && row.isManual ? row.displayAmount : undefined);
}

export function withManualAmount(row: ShoppingItem, amount: string, append = false, eventId?: string): ShoppingItem {
  // Existing installations have generated rows with no stored calculation yet.
  if (!row.plan && !row.isManual && eventId) {
    row = { ...row, plan: { eventId, demand: row.displayAmount } };
  }
  const updated: ShoppingItem = { ...row, ...shoppingAmount(amount), isManual: true, isStaple: false };
  if (row.plan) {
    if (append && !row.plan.override && updated.totalAmount != null && row.totalAmount != null) {
      const old = shoppingAmount(row.plan.extra ?? "").totalAmount ?? 0;
      updated.plan = { ...row.plan, extra: round(old + updated.totalAmount - row.totalAmount) + updated.unit };
    } else {
      updated.plan = { ...row.plan, extra: undefined, override: true };
    }
  }
  return updated;
}

// Ignore server timestamps, sort positions and optional defaults when comparing
// a preview with the same rows returned from the server.
export function sameShoppingRow(a: ShoppingItem | undefined, b: ShoppingItem | undefined) {
  if (!a || !b) return a === b;
  const key = (r: ShoppingItem) => [
    r.id, r.standardName, r.category, r.displayAmount, r.totalAmount, r.unit,
    r.sources, r.isStaple, !!r.isManual, !!r.nonStockable, r.checked, r.inFridgeHint || "",
    r.plan?.eventId, r.plan?.demand, r.plan?.extra, !!r.plan?.override, r.plan?.purchased,
  ];
  return JSON.stringify(key(a)) === JSON.stringify(key(b));
}

export function shoppingDiff(before: ShoppingItem[], after: ShoppingItem[]): ShoppingChange[] {
  const old = new Map(before.map(r => [r.id, r]));
  const changes: ShoppingChange[] = [];
  for (const row of after) {
    const previous = old.get(row.id);
    old.delete(row.id);
    if (!sameShoppingRow(previous, row)) changes.push({ before: previous ?? null, after: row });
  }
  for (const row of old.values()) changes.push({ before: row, after: null });
  return changes;
}

export function previewShopping(event: MealEvent, recipes: Recipe[], state: Inputs): ShoppingPreview {
  const { shoppingItems, pantryStaples, fridgeItems, ingredientZoneMap } = state;
  const byId = new Map(recipes.map(r => [r.id, r]));
  const plans = event.orderedDishes.flatMap(dish => {
    const recipe = byId.get(dish.recipeId);
    return recipe ? [{ recipe, portions: dish.portions || 1 }] : [];
  });
  const required = aggregateShoppingList(plans, pantryStaples, fridgeItems);
  const unclaimed = new Set(shoppingItems);
  const ids = new Set(shoppingItems.map(r => r.id));
  const next: ShoppingItem[] = [];
  const covered: ShoppingItem[] = [];

  for (const item of required) {
    const { standardName: name, unit, totalAmount: demand } = item;
    const rows = shoppingItems.filter(r => r.standardName === name);
    // Keep checked purchases as separate receipts. A top-up must never mark
    // the original purchase as pending or send it to the fridge twice.
    const receipts = rows.filter(r => r.checked && (!r.plan || r.plan.eventId === event.id));
    const stocks = fridgeItems.filter(r => r.standardName === name);
    const available = stocks.flatMap(r => stockAmounts(r, unit));
    const bought = receipts.map(row => {
      const parsed = row.totalAmount == null || !row.unit ? shoppingAmount(row.displayAmount) : row;
      return convertAmount(parsed.totalAmount, parsed.unit, unit);
    });
    const sum = (list: (number | null)[]) => round(list.reduce<number>((a, b) => a + Math.max(0, b ?? 0), 0));
    const fridge = sum(available);
    const purchased = sum(bought);
    const plan: ShoppingPlan = { eventId: event.id, demand: item.displayAmount };
    if (purchased) plan.purchased = purchased + unit;
    if (bought.includes(null)) {
      plan.purchased = receipts.map(r => r.displayAmount).join(" + ") + "（请核对）";
    }
    const computed: ShoppingItem = { ...item, plan, category: ingredientZoneMap[name] || item.category };
    if (fridge) computed.inFridgeHint = `冰箱已有 ${fridge}${unit}`;
    if (available.includes(null) || (stocks.length && demand == null)) {
      computed.inFridgeHint = `${computed.inFridgeHint}（请核对用量）`;
    }

    const pending = rows.filter(r => !r.checked);
    const prior = pending.find(r => r.plan || !r.isManual) ?? pending[0];
    const manual = prior && manualPart(prior);
    const extra = shoppingAmount(manual ?? "");
    const added = convertAmount(extra.totalAmount, extra.unit, unit);
    const overridden = prior?.plan?.override && prior.plan.eventId === event.id;
    const fuzzyBought = demand == null && receipts.some(r => r.displayAmount === item.displayAmount
      && r.plan?.eventId === event.id && r.plan.demand === item.displayAmount);
    const missing = demand == null ? null : Math.max(0, round(demand - purchased - fridge));
    if (overridden) {
      computed.isStaple = false;
    } else if (item.isStaple || missing === 0 || fuzzyBought) {
      covered.push(computed);
      // Pantry rows drive the existing shelf controls. An explicit manual
      // request takes priority over the shelf and is retained below.
      if (!item.isStaple || manual || receipts.length) continue;
    } else if (missing != null) {
      Object.assign(computed, shoppingAmount(missing + unit));
    }

    if (prior && manual && (overridden || (added != null && missing != null))) {
      computed.isManual = true;
      if (overridden) {
        plan.override = true;
        Object.assign(computed, shoppingAmount(manual));
      } else {
        plan.extra = added! + unit;
        Object.assign(computed, shoppingAmount(round(missing! + added!) + unit));
      }
    }
    if (prior && (!manual || computed.isManual)) {
      computed.id = prior.id;
      computed.sortOrder = prior.sortOrder;
      unclaimed.delete(prior);
    } else {
      for (let n = 2; ids.has(computed.id); n++) computed.id = `${item.id}-${n}`;
      ids.add(computed.id);
    }
    next.push(computed);
  }

  for (const row of unclaimed) {
    if (row.checked || (row.isManual && !row.plan)) {
      next.push(row);
    } else {
      const extra = manualPart(row);
      if (extra) next.push({
        ...row, ...shoppingAmount(extra), checked: false, isManual: true, isStaple: false,
        plan: null, sources: ["随手添项"], inFridgeHint: null,
      });
    }
  }
  return { event, next, changes: shoppingDiff(shoppingItems, next), covered };
}
