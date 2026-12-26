import type { Recipe } from "@/types/kitchen";
import { foodKey, foodMentions, tabooFoods } from "./dict/taboos";

interface TabooTerm {
  term: string;
  sensitivity: string;
  family: Set<string>;
  seasonings: Set<string>;
}

export interface ParsedTabooRule {
  raw: string;
  person: string;
  reason: string;
  terms: TabooTerm[];
}

export interface TabooConflict {
  ruleText: string;
  person: string;
  reason: string;
  term: string;
  sensitivity: string;
  level: "confirmed" | "review";
  source: "ingredient" | "seasoning" | "category" | "title" | "tag";
  matchedItems: string[];
}

const preferencePrefix = /^(?:不能吃|不吃|忌口|忌|少放|不要放|不要|不放|不加|免|拒绝)+/;

// Common shorthand, only when it accounts for the entire name.
function splitAromatics(name: string): string[] {
  return /^[葱姜蒜]{2,3}$/.test(name) ? [...name] : [name];
}

function parseClause(clause: string): TabooTerm[] {
  const sensitivity = clause.match(/过敏|不耐受/)?.[0] ?? "";
  const core = clause.replace(preferencePrefix, "")
    .replace(/^(?:过敏|不耐受|对(?=.+(?:过敏|不耐受)$))/, "")
    .replace(/(?:过敏|不耐受|忌口)$/, "");
  // Preserve 和牛 and 调和油 while accepting phrases such as 姜和蒜.
  return core.split(/(?<=\S)(?:和(?!油)|与)(?=\S)/)
    .map(part => part.replace(preferencePrefix, ""))
    .filter(term => term && term !== "和" && term !== "与")
    .flatMap(splitAromatics)
    .map(term => ({ term, sensitivity, ...tabooFoods(term, !!sensitivity) }));
}

export function parseTabooRule(rawRule: string): ParsedTabooRule | null {
  const raw = rawRule.trim();
  const named = raw.match(/^([^：:]+?)\s*[：:]\s*(.+)$/);
  const person = named ? named[1].trim() : "好友";
  const reason = named ? named[2].trim() : raw;
  const terms = reason.normalize("NFKC")
    .replace(/\s+(过敏|不耐受)/g, "$1")
    .replace(/([a-z])\s+酱/gi, "$1酱")
    .split(/[、/,;。!！\s]+/)
    .flatMap(parseClause);
  return terms.length ? { raw, person, reason, terms } : null;
}

// Match whole ingredient names, including unfamiliar ones. Do not look for
// individual dictionary words inside a new compound name.
const amount = /(?:\d+(?:[./~～-]\d+)?|[一二两三四五六七八九十半几]+)\s*(?:ml|kg|g|l|调味勺|调料勺|饭勺|小勺|大勺|[勺片滴块根个瓣克斤两颗段把粒条只盖])/i;
const notes = /[:(]|适量|少许|少量|切[丝片段末块粒]|拍碎|拍扁/;

function ingredientNames(line: string): string[] {
  return line.normalize("NFKC").split(/[、,;+\n]|(?<!\d)\/(?!\d)/)
    .map(part => part.split(notes, 1)[0].split(amount, 1)[0].trim())
    .filter(Boolean)
    .flatMap(splitAromatics);
}

function collectEvidence(recipe: Recipe) {
  const ingredients = new Set<string>();
  const aquatic = new Set<string>();
  function add(line: string, isAquatic = false) {
    for (const name of ingredientNames(line)) {
      ingredients.add(name);
      if (isAquatic) aquatic.add(name);
    }
  }
  for (const ing of recipe.ingredients ?? []) {
    if (ing.standardName) add(ing.standardName, ing.category === "水产区");
    if (ing.rawName) add(ing.rawName);
  }
  for (const bowl of recipe.ingredientBowls ?? []) {
    for (const line of bowl.items ?? []) add(line);
  }
  for (const line of recipe.condiments ?? []) add(line);
  return {
    ingredients: [...ingredients],
    aquatic: [...aquatic],
    title: foodMentions(recipe.title),
    tags: (recipe.tags ?? []).flatMap(foodMentions),
  };
}

function matchTerm(term: TabooTerm, evidence: ReturnType<typeof collectEvidence>) {
  const matches = (name: string) => term.family.has(foodKey(name));
  const direct = evidence.ingredients.filter(matches);
  if (direct.length) return { level: "confirmed", source: "ingredient", matchedItems: direct } as const;

  const sauces = evidence.ingredients.filter(name => term.seasonings.has(foodKey(name)));
  if (sauces.length) return { level: "review", source: "seasoning", matchedItems: sauces } as const;
  if (term.family.has("海鲜") && evidence.aquatic.length) {
    return { level: "review", source: "category", matchedItems: evidence.aquatic } as const;
  }
  const title = evidence.title.filter(matches);
  if (title.length) return { level: "review", source: "title", matchedItems: title } as const;
  const tags = evidence.tags.filter(matches);
  if (tags.length) return { level: "review", source: "tag", matchedItems: tags } as const;
}

// Prepare once per menu. One person's rule may contain both a confirmed
// ingredient and another term that still needs checking.
export function createTabooChecker(rules: string[]) {
  const parsed = [...new Set(rules)].map(parseTabooRule).filter((rule): rule is ParsedTabooRule => !!rule);
  return (recipe: Recipe): TabooConflict[] => {
    if (!parsed.length) return [];
    const evidence = collectEvidence(recipe);
    const hits: TabooConflict[] = [];
    for (const rule of parsed) {
      for (const term of rule.terms) {
        const match = matchTerm(term, evidence);
        if (!match) continue;
        hits.push({
          ruleText: rule.raw, person: rule.person, reason: rule.reason,
          term: term.term, sensitivity: term.sensitivity, ...match,
          matchedItems: [...new Set(match.matchedItems)].slice(0, 3),
        });
      }
    }
    return hits;
  };
}

export function detectRecipeTabooConflicts(recipe: Recipe, tabooRules: string[]): TabooConflict[] {
  return createTabooChecker(tabooRules)(recipe);
}
