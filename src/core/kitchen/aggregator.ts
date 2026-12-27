import type { FridgeItem, Recipe, ShoppingItem } from "@/types/kitchen";
import { shoppingCategory } from "./dict/ingredients";
import { parseFreeIngredientLine } from "./parser";
import { createPantryMatcher, ingredientRequirement } from "./pantry";
import { scaleIngredients, scaleIngredientsByMultiplier } from "./scaler";

const measures: Record<string, [string, number]> = {
  g: ["g", 1], 克: ["g", 1], kg: ["g", 1000], 千克: ["g", 1000], 公斤: ["g", 1000],
  mg: ["g", 0.001], 毫克: ["g", 0.001], 斤: ["g", 500], 两: ["g", 50],
  ml: ["ml", 1], 毫升: ["ml", 1], l: ["ml", 1000], 升: ["ml", 1000],
};

const round = (value: number) => Number(value.toFixed(6));

export function convertAmount(amount: number | null | undefined, from: string, to: string): number | null {
  if (amount == null || !Number.isFinite(amount) || !from || !to) return null;
  if (from === to) return amount;
  const a = measures[from.toLowerCase()];
  const b = measures[to.toLowerCase()];
  return a && b && a[0] === b[0] ? round(amount * a[1] / b[1]) : null;
}

function formatFridgeHint(f: FridgeItem): string {
  if (f.note?.trim()) {
    return `冰箱已有 ${f.note.trim()}`;
  }
  if (f.quantity != null && f.quantity > 0) {
    return `冰箱已有 ${f.quantity}${f.unit || ""}`;
  }
  return f.zone ? `冰箱${f.zone}已有` : "冰箱已有";
}

export interface SelectedRecipePlan {
  recipe: Recipe;
  portions?: number;
  servings?: number;
}

export function aggregateShoppingList(
  plans: SelectedRecipePlan[],
  pantryStaples: string[],
  fridgeItems: FridgeItem[] = [],
): ShoppingItem[] {
  const matchPantry = createPantryMatcher(pantryStaples);
  const fridgeMap = new Map<string, FridgeItem>();
  for (const f of fridgeItems) {
    fridgeMap.set(f.standardName, f);
  }

  interface Bucket {
    standardName: string;
    category: ShoppingItem["category"];
    unitAmounts: Map<string, number>;
    fuzzyNotes: Set<string>;
    sources: Set<string>;
    isStaple: boolean;
  }

  const buckets = new Map<string, Bucket>();

  for (const { recipe, portions, servings } of plans) {
    if (recipe.isDraft) continue;
    const dishPortions = portions !== undefined && portions > 0 ? portions : undefined;
    const scaledList =
      dishPortions !== undefined
        ? scaleIngredientsByMultiplier(recipe.ingredients, dishPortions)
        : scaleIngredients(recipe.ingredients, recipe.baseServings, servings);
    const sourceLabel =
      dishPortions && dishPortions > 1 ? `${recipe.title}×${dishPortions}` : recipe.title;

    for (const ing of scaledList) {
      const key = ingredientRequirement(ing);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          standardName: key,
          category: shoppingCategory(key, ing.category),
          unitAmounts: new Map(),
          fuzzyNotes: new Set(),
          sources: new Set(),
          isStaple: !!matchPantry(key),
        };
        buckets.set(key, bucket);
      }

      bucket.sources.add(sourceLabel);
      if (ing.scaledAmount !== null) {
        // Combine compatible recipe units before subtracting inventory. Prefer
        // the smaller measure so a 50 g top-up does not get rounded to 0.1 kg.
        let unit = ing.unit;
        // Cooking mode rounds for display. Keep the recorded precision for
        // shopping, so e.g. 0.25 kg contributes 250 g, not 300 g.
        let amount = dishPortions && ing.amount != null ? round(ing.amount * dishPortions) : ing.scaledAmount;
        for (const [priorUnit, priorAmount] of bucket.unitAmounts) {
          const ratio = convertAmount(1, priorUnit, unit);
          if (ratio === null && priorUnit !== unit) continue;
          if (ratio != null && ratio < 1) {
            unit = priorUnit;
            amount = priorAmount + convertAmount(amount, ing.unit, unit)!;
          } else {
            bucket.unitAmounts.delete(priorUnit);
            amount += priorAmount * (ratio ?? 1);
          }
          break;
        }
        bucket.unitAmounts.set(unit, round(amount));
      } else {
        bucket.fuzzyNotes.add(ing.displayText);
      }
    }
  }

  const result: ShoppingItem[] = [];
  for (const bucket of buckets.values()) {
    const amountParts: string[] = [];
    let primaryAmount: number | null = null;
    let primaryUnit = "";

    for (const [unit, sum] of bucket.unitAmounts.entries()) {
      amountParts.push(`${sum}${unit}`);
      if (primaryAmount === null && bucket.unitAmounts.size === 1) {
        primaryAmount = sum;
        primaryUnit = unit;
      }
    }
    if (bucket.fuzzyNotes.size > 0) {
      primaryAmount = null;
      primaryUnit = "";
      amountParts.push(...bucket.fuzzyNotes);
    }

    const fridgeHit = fridgeMap.get(bucket.standardName);
    result.push({
      id: `shop-${bucket.standardName}`,
      standardName: bucket.standardName,
      category: bucket.category,
      totalAmount: primaryAmount,
      unit: primaryUnit,
      displayAmount: amountParts.join(" + ") || "适量",
      sources: Array.from(bucket.sources),
      isStaple: bucket.isStaple,
      isManual: false,
      nonStockable: false,
      inFridgeHint: fridgeHit ? formatFridgeHint(fridgeHit) : undefined,
      checked: false,
    });
  }

  return result.sort((a, b) => Number(a.isStaple) - Number(b.isStaple));
}

export function shoppingAddition(input: string, items: ShoppingItem[]) {
  const parsed = parseFreeIngredientLine(input);
  if (!parsed) return null;
  const matches = items.filter(item => item.standardName === parsed.standardName);
  const existing = matches.find(item => !item.checked && !item.isStaple && item.unit === parsed.unit)
    ?? matches.find(item => !item.checked && !item.isStaple)
    ?? matches.find(item => !item.checked || parsed.amount == null);
  const amount = parsed.amount != null ? `${parsed.amount}${parsed.unit}` : parsed.amountText || "适量";
  const sum = existing?.totalAmount != null && parsed.amount != null && existing.unit === parsed.unit
    ? Number((existing.totalAmount + parsed.amount).toFixed(6))
    : null;
  return { parsed, existing, amount, sum };
}
