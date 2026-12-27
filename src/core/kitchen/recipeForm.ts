import type { IngredientBowl, Recipe, RecipeStep, SpiceLevel } from "@/types/kitchen";
import { makeUid, type BatchDraft } from "./recipeEditing";

export interface StepDraft extends Pick<RecipeStep, "imageFileId" | "inlineIngredients"> {
  uid: string;
  text: string;
  heat: string;
  timerSeconds: number | "";
  showHeatOptions: boolean;
  showTimerOptions: boolean;
}

export const emptyBatch = (): BatchDraft => ({
  uid: makeUid("batch"),
  name: "",
  showPresets: false,
  items: [{ uid: makeUid("item"), text: "" }],
});

export const emptyStep = (): StepDraft => ({
  uid: makeUid("step"),
  text: "",
  heat: "",
  timerSeconds: "",
  showHeatOptions: false,
  showTimerOptions: false,
});

// Keep the full form locally. A recipe sent to the server omits unfinished rows.
export interface RecipeForm {
  title: string;
  coverImage: string;
  isSignature: boolean;
  showOnMenu: boolean | null;
  spiceLevel: SpiceLevel | null;
  isDraft: boolean;
  selectedTags: string[];
  note: string;
  batchCards: BatchDraft[];
  stepCards: StepDraft[];
  rawMemo: string;
  quickTagInput: string;
}

export interface RecipeEdit {
  id: string;
  // Last recipe seen by the editor. Null means it has not been created yet.
  // Omit the duplicate data when the form itself represents that version.
  base?: string | null;
  form: RecipeForm;
}

export function recipeForm(recipe?: Recipe): RecipeForm {
  return {
    title: recipe?.title ?? "",
    coverImage: recipe?.coverImage ?? "",
    isSignature: Boolean(recipe?.isSignature),
    showOnMenu: recipe?.showOnMenu ?? null,
    spiceLevel: recipe?.spiceLevel ?? null,
    isDraft: recipe ? Boolean(recipe.isDraft) : true,
    selectedTags: recipe?.tags ?? [],
    note: recipe?.note || recipe?.pinnedTip || "",
    batchCards: recipe?.ingredientBowls?.length ? recipe.ingredientBowls.map((b) => ({
      uid: b.id || makeUid("batch"),
      name: /^(?:碗|材料)\s*\d+$/.test(b.name) ? "" : b.name,
      showPresets: false,
      items: (b.items.length ? b.items : [""]).map(text => ({ uid: makeUid("item"), text })),
    })) : [emptyBatch()],
    stepCards: recipe?.steps?.length ? recipe.steps.map((s) => ({
      ...emptyStep(),
      text: s.text,
      heat: s.heat || "",
      timerSeconds: s.timerSeconds ?? "",
      imageFileId: s.imageFileId,
      inlineIngredients: s.inlineIngredients,
    })) : [emptyStep()],
    rawMemo: "",
    quickTagInput: "",
  };
}

export function isBlankRecipeForm(form: RecipeForm) {
  return !(form.title.trim() || form.note.trim() || form.coverImage || form.selectedTags.length ||
    form.quickTagInput.trim() || form.rawMemo.trim() || form.isSignature || form.spiceLevel ||
    form.showOnMenu !== null || form.batchCards.some(b => b.name.trim() || b.items.some(i => i.text.trim())) ||
    form.stepCards.some(s => s.text.trim() || s.heat || s.timerSeconds));
}

export function recipeFields(form: RecipeForm) {
  const { batchCards, stepCards } = form;
  let bowlSeq = 0;
  const validBatches: IngredientBowl[] = batchCards
    .map((b) => ({
      id: b.uid,
      rawName: b.name.trim(),
      items: b.items.map((i) => i.text.trim()).filter(Boolean),
    }))
    .filter((b) => b.items.length > 0)
    .map((b) => {
      if (b.rawName === "调料") {
        return { id: b.id, name: "调料", items: b.items };
      }
      bowlSeq += 1;
      return { id: b.id, name: b.rawName || `碗 ${bowlSeq}`, items: b.items };
    });

  const validSteps: RecipeStep[] = stepCards
    .map((s) => ({
      imageFileId: s.imageFileId,
      inlineIngredients: s.inlineIngredients,
      text: s.text.trim(),
      heat: s.heat.trim() || undefined,
      timerSeconds: Number(s.timerSeconds) > 0 ? Number(s.timerSeconds) : undefined,
    }))
    .filter((s) => Boolean(s.text))
    .map((s, idx) => ({ stepNo: idx + 1, ...s }));

  return {
    title: form.title.trim(),
    coverImage: form.coverImage || undefined,
    isSignature: form.isSignature,
    showOnMenu: form.showOnMenu,
    spiceLevel: form.spiceLevel,
    isDraft: form.isDraft,
    tags: form.selectedTags,
    note: form.note.trim() || undefined,
    ingredientBowls: validBatches,
    steps: validSteps,
  };
}
