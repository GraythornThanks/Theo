import { describe, expect, it } from "vitest";
import { deriveIngredientsFromBowls } from "@/core/kitchen/parser";
import { ingredientNames, moveIngredient, type BatchDraft } from "@/core/kitchen/recipeEditing";
import type { RecipeIngredient } from "@/types/kitchen";

function bowl(uid: string, ...lines: string[]): BatchDraft {
  return {
    uid, name: uid, showPresets: false,
    items: lines.map((text, i) => ({ uid: uid + i, text })),
  };
}

describe("recipe editor drag and drop", () => {
  it("moves a whole row before the intended item, preserving both bowls and the original draft", () => {
    const before = [bowl("a", "红豆", "花生米 1把"), bowl("b", "红枣", "枸杞")];
    const [from, to] = moveIngredient(before, "a1", "b", "b1");
    expect(from.items).toEqual([before[0].items[0]]);
    expect(to.items).toEqual([before[1].items[0], before[0].items[1], before[1].items[1]]);
    expect(before.map(b => b.items.length)).toEqual([2, 2]);
  });

  it("reuses an empty destination and leaves an editable input in the source", () => {
    const before = [bowl("a", "红糖"), bowl("b", "")];
    for (const beforeId of ["b0", undefined]) {
      const [from, to] = moveIngredient(before, "a0", "b", beforeId);
      expect(from.items.map(item => item.text)).toEqual([""]);
      expect(from.items[0].uid).not.toBe("a0");
      expect(to.items).toEqual(before[0].items);
    }
  });

  it("reorders in both directions, and ignores missing targets, blank and self drops", () => {
    const before = [bowl("a", "红枣", "枸杞", "桂圆"), bowl("b", "")];
    const after = moveIngredient(before, "a0", "a");
    expect(ingredientNames(after[0])).toBe("枸杞、桂圆、红枣");
    expect(moveIngredient(after, "a0", "a", "a1")).toEqual(before);
    expect(moveIngredient(before, "a0", "a", "a0")).toBe(before);
    expect(moveIngredient(before, "b0", "a")).toBe(before);
    expect(moveIngredient(before, "a0", "missing")).toBe(before);
    expect(moveIngredient(before, "a0", "b", "a1")).toBe(before);
  });

  it("inserts names as written without blanks, quantities or shopping aliases", () => {
    const ingredients = bowl("a", "  胡萝卜 1根", "", "土豆300g 切块", "食盐 1/4 调料勺", "黄芪4～6片");
    expect(ingredientNames(ingredients)).toBe("胡萝卜、土豆、食盐、黄芪");
  });

  it("keeps hand-entered amounts, categories and roles on move but reparses edited rows", () => {
    const salt: RecipeIngredient = {
      rawName: "食盐 1/4 调料勺", standardName: "盐", amount: null, unit: "",
      amountText: "1/4 调料勺", category: "调味品", role: "seasoning",
    };
    const result = deriveIngredientsFromBowls([
      { id: "b", name: "碗 1", items: ["食盐 1/4 调料勺", "食盐 2克"] },
    ], [salt]);
    expect(result[0]).toEqual(salt);
    expect(result[1]).toMatchObject({ amount: 2, unit: "克" });
  });
});
