import type { RecipeIngredient, ShoppingItem } from "@/types/kitchen";

// Only equivalent spellings share a type. An unspecified starch is never a
// substitute for a named variety. A pantry may also contain e.g. 木薯淀粉.
export function starchName(name: string): string | undefined {
  const clean = name.trim();
  if (clean === "马铃薯淀粉") return "土豆淀粉";
  if (clean === "地瓜淀粉" || clean === "甘薯淀粉") return "红薯淀粉";
  if (clean === "生粉") return "淀粉";
  return clean.endsWith("淀粉") && clean !== "水淀粉" ? clean : undefined;
}

// Old recipes sometimes retain the aisle label in standardName. Consult
// their original line without rewriting the recipe or its quantities.
export function ingredientRequirement(ingredient: RecipeIngredient): string {
  const name = ingredient.standardName.trim();
  if (name === "淀粉面粉" || name === "淀粉") {
    const raw = ingredient.rawName?.trim().split(/[\s\d:：,，(（]|适量|少许|少量/, 1)[0];
    if (raw && starchName(raw)) return raw;
  }
  return name;
}

/** Return the actual shelf label, not a made-up generic stock item. */
export function createPantryMatcher(names: string[]) {
  const exact = new Set(names);
  const starches = new Map<string, string>();
  for (const name of names) {
    const type = starchName(name);
    if (type && !starches.has(type)) starches.set(type, name);
  }
  return (requirement: string): string | undefined => {
    if (exact.has(requirement)) return requirement;
    const type = starchName(requirement);
    if (!type) return undefined;
    return starches.get(type) ?? (type === "淀粉" ? starches.values().next().value : undefined);
  };
}

// Only generated, unpurchased requirements follow the shelf. An explicit
// request to buy more remains visible even if that starch is already stocked.
export function refreshStarchItems(items: ShoppingItem[], pantry: string[]): ShoppingItem[] {
  const match = createPantryMatcher(pantry);
  return items.map(item => {
    if (item.checked || item.isManual || !starchName(item.standardName)) return item;
    const isStaple = !!match(item.standardName);
    return item.isStaple === isStaple ? item : { ...item, isStaple };
  });
}
