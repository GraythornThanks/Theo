import { describe, expect, it } from "vitest";
import { deriveIngredientsFromBowls } from "@/core/kitchen/parser";
import { detectRecipeTabooConflicts } from "@/core/kitchen/taboo";
import type { Recipe } from "@/types/kitchen";

function dish(items: string[], overrides: Partial<Recipe> = {}): Recipe {
  const ingredientBowls = [{ id: "b", name: "用料", items }];
  return {
    id: "test", title: "家常菜", tags: [], steps: [], updatedAt: "",
    ingredients: deriveIngredientsFromBowls(ingredientBowls), ingredientBowls, ...overrides,
  };
}

describe("聚餐忌口匹配", () => {
  it.each([
    ["木姜子油", "生姜 5片"], ["木姜子油", "姜丝"], ["姜", "木姜子油 1勺"],
    ["生姜", "山胡椒油"], ["姜", "沙姜"], ["姜", "良姜"], ["姜", "姜黄"],
    ["木姜子油", "木姜子鲜果"], ["洋葱", "小葱"], ["葱", "紫皮洋葱"],
    ["牛奶", "牛腩"], ["牛肉", "牛奶"], ["牛肉", "牛油果"], ["牛", "牛蛙"],
    ["牛腩", "牛排"], ["羊肉", "羊肚菌"], ["花生", "核桃"], ["花生油", "花生米"],
    ["花生油", "核桃"], ["辣椒油", "豆瓣酱"], ["蒜", "蒜香粉替代品"],
    ["对虾", "虾仁"], ["和牛", "牛腩"], ["调和油", "油"],
    ["手作酱", "手作酱油"], ["花生", "花生味香精"],
  ])("忌口 %s 不会因用料 %s 误报", (rule, ingredient) => {
    expect(detectRecipeTabooConflicts(dish([ingredient]), [rule])).toEqual([]);
  });

  it.each([
    ["木姜子油", "山胡椒油1勺"], ["山胡椒油", "木姜子油 少许"], ["木姜子", "木姜子油"],
    ["姜", "姜片 2片"], ["生姜", "姜丝少许"], ["姜", "老姜（拍扁）"],
    ["洋葱", "白洋葱"], ["洋葱", "紫皮洋葱 切丝"], ["香菜", "芫荽"],
    ["牛肉", "牛小排 150g"], ["牛肉", "牛腩 600g 切大块"], ["牛肉", "肥牛卷"],
    ["花生", "花生米"], ["花生", "花生酱"], ["花生", "花生油"],
    ["海鲜", "花甲"], ["虾", "黑虎虾仁"], ["辛辣", "小米辣"], ["辣椒油", "辣椒油半勺"],
    ["西红柿", "番茄"], ["土豆", "马铃薯"], ["手作酱", "手作酱 1勺"], ["XO 酱", "ｘｏ酱 10g"],
    ["和牛", "和牛"], ["对虾", "对虾"], ["调和油", "调和油 1/2 勺"], ["姜", "葱姜蒜 适量"],
  ])("忌口 %s 能根据实际用料 %s 确认", (rule, ingredient) => {
    const hits = detectRecipeTabooConflicts(dish([ingredient]), [`小李：不吃${rule}`]);
    expect(hits).toMatchObject([{ person: "小李", level: "confirmed", source: "ingredient" }]);
    expect(hits[0].matchedItems).toHaveLength(1);
  });

  it("checks both names, old bowl-only recipes and standalone condiments", () => {
    const recipe = dish(["木姜子油 2滴"], {
      ingredients: [{ rawName: "自制辣油", standardName: "辣椒油", role: "seasoning", category: "粮油调味", amount: null, unit: "" }],
      condiments: ["花生酱"],
    });
    expect(detectRecipeTabooConflicts(recipe, ["自制辣油", "辣椒油", "木姜子油", "花生"])).toMatchObject([
      { matchedItems: ["自制辣油"] }, { matchedItems: ["辣椒油"] },
      { matchedItems: ["木姜子油"] }, { matchedItems: ["花生酱"] },
    ]);
  });

  it("uses the longest names in titles and emoji tags, without claiming the dish contains them", () => {
    const recipe = dish(["豆腐"], { title: "木姜子油拌牛油果", tags: ["🧅 紫洋葱", "牛奶"] });
    expect(detectRecipeTabooConflicts(recipe, ["生姜", "牛肉", "葱"])).toEqual([]);
    expect(detectRecipeTabooConflicts(recipe, ["姜、山胡椒油", "洋葱"])).toMatchObject([
      { level: "review", source: "title", matchedItems: ["木姜子油"] },
      { level: "review", source: "tag", matchedItems: ["紫洋葱"] },
    ]);
  });

  it("keeps the best evidence for each term, including mixed preferences and allergies", () => {
    const recipe = dish(["芫荽 1把", "蚝油 1勺"], { title: "香菜拌菜", tags: ["香菜", "洋葱"] });
    const rule = "阿明: 不吃香菜、对海鲜过敏，少放洋葱";
    expect(detectRecipeTabooConflicts(recipe, [rule])).toMatchObject([
      { person: "阿明", term: "香菜", level: "confirmed", matchedItems: ["芫荽"] },
      { person: "阿明", term: "海鲜", level: "review", source: "seasoning", matchedItems: ["蚝油"] },
      { person: "阿明", term: "洋葱", level: "review", source: "tag", matchedItems: ["洋葱"] },
    ]);
  });

  it("flags specific compound seasonings for review, not every sauce in the shopping category", () => {
    const recipe = dish(["沙茶酱", "豆瓣酱", "海鲜酱", "酱油"]);
    expect(detectRecipeTabooConflicts(recipe, ["花生", "辣椒油", "木姜子油"])).toEqual([]);
    expect(detectRecipeTabooConflicts(recipe, ["花生过敏", "海鲜", "不吃辣"])).toMatchObject([
      { level: "review", matchedItems: ["沙茶酱"] },
      { level: "review", matchedItems: ["海鲜酱"] },
      { level: "review", matchedItems: ["豆瓣酱"] },
    ]);
  });

  it("recognizes a separate ginger ingredient even when a longer name also occurs", () => {
    const recipe = dish(["木姜子油 1勺、姜末 3克", "姜末 3克"]);
    expect(detectRecipeTabooConflicts(recipe, ["小李：不吃姜和木姜子油"])).toMatchObject([
      { term: "姜", matchedItems: ["姜末"] }, { term: "木姜子油", matchedItems: ["木姜子油"] },
    ]);
  });

  it("keeps multiple names and fractions in one bowl separate without a structured ingredient list", () => {
    const recipe = dish(["木姜子油1/3调料勺、姜丝2～3片", "葱/蒜"], { ingredients: [] });
    expect(detectRecipeTabooConflicts(recipe, ["不吃葱姜蒜、木姜子油"])).toMatchObject([
      { matchedItems: ["葱"] }, { matchedItems: ["姜丝"] },
      { matchedItems: ["蒜"] }, { matchedItems: ["木姜子油"] },
    ]);
  });

  it("treats an aisle match without a recognized ingredient as uncertain", () => {
    const recipe = dish(["本地水产"]);
    recipe.ingredients[0].category = "水产区";
    expect(detectRecipeTabooConflicts(recipe, ["不吃海鲜"])).toMatchObject([
      { level: "review", source: "category", matchedItems: ["本地水产"] },
    ]);
  });
});
