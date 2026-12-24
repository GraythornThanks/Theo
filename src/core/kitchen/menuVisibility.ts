import type { Recipe } from "@/types/kitchen";

// The invite API enforces this same default in server/app/routers/invite.py.
const sauceLabels = ["酱料", "纯酱料", "酱", "酱汁", "蘸酱", "蘸料", "蘸汁", "蘸水", "料汁", "调味汁", "调味酱"];

export function defaultMenuVisibility({ title, tags }: Pick<Recipe, "title" | "tags">): boolean {
  const labels = tags.map(tag => tag.trim()).filter(Boolean);
  if (labels.length) {
    return labels.some(label => !sauceLabels.includes(label.replace(/^[^\p{L}\p{N}_]+/u, "")));
  }
  return /配|佐/.test(title) || !sauceLabels.some(label => title.trim().endsWith(label));
}

export function isOnGuestMenu(recipe: Recipe): boolean {
  return !recipe.isDraft && (recipe.showOnMenu ?? defaultMenuVisibility(recipe));
}
