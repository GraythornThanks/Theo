import type { IdeaGroup, Recipe, RecipeIdea } from "@/types/kitchen";

export const ideaGroups = { learn: "想学", record: "待录入" } as const;
export type PendingRecipe = Recipe & { isDraft: true; idea: RecipeIdea };

export function isPendingRecipe(recipe: Recipe): recipe is PendingRecipe {
  return !!recipe.isDraft && !!recipe.idea;
}

export function referenceUrl(input: string): string {
  const value = input.trim();
  if (!/^https?:\/\/\S+$/i.test(value)) return "";
  try {
    const url = new URL(value);
    return url.username || url.password ? "" : url.href;
  } catch {
    return "";
  }
}

export function readIdea(raw: Recipe["idea"]): RecipeIdea | undefined {
  if (!raw || (raw.group !== "learn" && raw.group !== "record")) return;
  return {
    group: raw.group,
    started: raw.started === true,
    position: Number.isFinite(raw.position) ? raw.position : 0,
    source: typeof raw.source === "string" ? raw.source : "",
    url: typeof raw.url === "string" ? referenceUrl(raw.url) : "",
    image: typeof raw.image === "string" &&
      /^(?:\/api\/media\/[a-f0-9]{64}\.(?:jpg|png|webp)|data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/.test(raw.image)
      ? raw.image : "",
  };
}

export function duplicateDish(recipes: Recipe[], title: string, except?: string) {
  const key = (s: string) => s.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  const wanted = key(title);
  return wanted ? recipes.find(r => r.id !== except && key(r.title) === wanted) : undefined;
}

export function inGroup(recipes: Recipe[], group: IdeaGroup) {
  return recipes.filter(isPendingRecipe).filter(r => r.idea.group === group)
    .sort((a, b) => a.idea.position - b.idea.position || a.id.localeCompare(b.id));
}

export function newIdea(recipes: Recipe[], group: IdeaGroup, title: string): PendingRecipe {
  return {
    id: "idea-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10),
    title: title.trim(), isDraft: true, tags: [], ingredients: [], ingredientBowls: [], steps: [],
    idea: {
      group, started: false, source: "", url: "", image: "",
      position: (inGroup(recipes, group)[0]?.idea.position ?? 1) - 1,
    },
  };
}

// Normally a move writes only the dragged row. Re-space ties from concurrent
// inserts or exhausted floating point precision without touching other groups.
export function moveIdea(recipes: Recipe[], id: string, group: IdeaGroup, before?: string): PendingRecipe[] {
  const source = recipes.find(r => r.id === id);
  if (!source || !isPendingRecipe(source) || before === id) return [];
  const items = inGroup(recipes, group);
  const list = items.filter(r => r.id !== id);
  const index = before ? list.findIndex(r => r.id === before) : list.length;
  if (index < 0 || items[index]?.id === id) return [];
  const left = list[index - 1]?.idea.position;
  const right = list[index]?.idea.position;
  const position = left == null ? (right ?? 1) - 1 : right == null ? left + 1 : (left + right) / 2;
  const moved = { ...source, idea: { ...source.idea, group, position } };
  if ((left == null || left < position) && (right == null || right > position)) return [moved];
  list.splice(index, 0, moved);
  return list.map((r, i) => ({ ...r, idea: { ...r.idea, position: i } }));
}
