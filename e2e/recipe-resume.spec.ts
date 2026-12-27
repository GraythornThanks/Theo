import { expect, test, type Page } from "@playwright/test";
import type { Recipe } from "../src/types/kitchen";

const original: Recipe = {
  id: "soup", title: "五红汤", tags: ["汤"], ingredients: [], ingredientBowls: [],
  steps: [{ stepNo: 1, text: "上汽后蒸两小时" }], updatedAt: "2026-12-26T01:00:00Z",
};

async function kitchen(page: Page) {
  const session = { authenticated: true, role: "owner", user: { id: "cook", role: "owner" } };
  const recipes = new Map([[original.id, original]]);
  const writes: Recipe[] = [];
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route =>
    route.fulfill({ json: { ...session, recipes: [...recipes.values()] } }));
  await page.route("**/api/recipes/*", route => {
    const request = route.request();
    const id = request.url().split("/").pop()!;
    if (request.method() === "DELETE") {
      recipes.delete(id);
      return route.fulfill({ json: { ok: true } });
    }
    if (id === "tags") return route.fulfill({ json: { ok: true } });
    const body = request.postDataJSON();
    writes.push(body);
    const recipe = { ...body, updatedAt: new Date().toISOString() };
    recipes.set(id, recipe);
    return route.fulfill({ json: { ok: true, recipe } });
  });
  return { recipes, writes };
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.describe("mobile recipe recovery", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test("untitled input survives back and reload, including rows a normalized recipe would omit", async ({ page }) => {
    const { writes } = await kitchen(page);
    await page.goto("/recipes");
    await button(page, "新建").tap();
    await page.getByLabel("第 1 组用料的名字").fill("腌料");
    await button(page, "标注火候").tap();
    await button(page, "中小火").tap();
    await button(page, "设置倒计时").tap();
    await page.getByLabel("倒计时秒数").fill("90");
    await button(page, "选分类").tap();
    await page.getByLabel("新建分类").fill("夜宵");
    await button(page, "粘贴文本拆解").tap();
    await page.getByLabel("菜谱原文").fill("待整理\n  保持原样");
    await page.goBack();
    await button(page, "新建").tap();
    await expect(page.getByLabel("菜谱原文")).toHaveValue("待整理\n  保持原样");
    await page.getByLabel("心得备注").fill("刚写完的备注");
    await page.reload();
    await expect(page.getByText("已恢复上次编辑")).toBeVisible();
    await expect(page.getByLabel("菜谱名称")).toHaveValue("");
    await expect(page.getByLabel("心得备注")).toHaveValue("刚写完的备注");
    await expect(page.getByLabel("第 1 组用料的名字")).toHaveValue("腌料");
    await expect(button(page, "标注火候")).toHaveText("中小火");
    await expect(page.getByLabel("倒计时秒数")).toHaveValue("90");
    await expect(page.getByLabel("新建分类")).toHaveValue("夜宵");
    await button(page, "清空重写").tap();
    await button(page, "继续编辑").tap();
    await expect(page.getByLabel("心得备注")).toHaveValue("刚写完的备注");
    await button(page, "清空重写").tap();
    await page.getByRole("dialog").getByRole("button", { name: "清空重写" }).tap();
    await expect(page.getByLabel("心得备注")).toHaveValue("");
    await page.reload();
    await expect(page.getByLabel("第 1 组用料的名字")).toHaveValue("");
    await expect(page.getByText("已恢复上次编辑")).toHaveCount(0);
    expect(writes).toHaveLength(0);
  });

  test("immediate exit, new, draft box and finish all use one recipe ID", async ({ page }) => {
    const { recipes, writes } = await kitchen(page);
    await page.goto("/recipes");
    await button(page, "新建").tap();
    await page.getByLabel("第 1 步做法").fill("锅烧热");
    await button(page, "再加一步").tap();
    await page.getByLabel("第 1 组用料的名字").fill("料汁");
    await page.getByLabel("菜谱名称").fill("葱油饼");
    await button(page, "返回").tap();
    await expect(button(page, "草稿箱 1")).toBeVisible();
    await expect.poll(() => writes.length).toBe(1);
    const draft = writes[0];
    expect(draft).toMatchObject({ title: "葱油饼", isDraft: true, ingredientBowls: [] });
    await page.reload();
    await button(page, "新建").tap();
    await expect(page.getByLabel("菜谱名称")).toHaveValue("葱油饼");
    await expect(page.getByLabel("第 1 组用料的名字")).toHaveValue("料汁");
    await page.getByLabel("第 2 步做法").fill("烙到两面金黄");
    await button(page, "返回").tap();
    await button(page, "草稿箱 1").tap();
    await button(page, "继续编辑").tap();
    await expect(page.getByLabel("第 2 步做法")).toHaveValue("烙到两面金黄");
    await expect(page.getByLabel("第 1 组用料的名字")).toHaveValue("料汁");
    await button(page, "完成").tap();
    await expect(page.getByRole("heading", { name: "葱油饼" })).toBeVisible();
    await expect.poll(() => recipes.get(draft.id)?.isDraft).toBe(false);
    await button(page, "返回菜本").tap();
    await button(page, "新建").tap();
    await expect(page.getByLabel("菜谱名称")).toHaveValue("");
    await expect(page.getByText("已恢复上次编辑")).toHaveCount(0);
    expect(new Set(writes.map(w => w.id))).toEqual(new Set([draft.id]));
    expect(recipes.size).toBe(2);
  });
});

test("starting another recipe leaves the first in the draft box with unfinished rows", async ({ page }) => {
  const { writes } = await kitchen(page);
  await page.goto("/recipes/new");
  await page.getByLabel("菜谱名称").fill("糖醋排骨");
  await expect.poll(() => writes.length).toBe(1);
  await page.getByLabel("第 1 组用料的名字").fill("腌肉");
  await page.reload();
  await button(page, "另建一份").click();
  await expect(page.getByLabel("菜谱名称")).toHaveValue("");
  await page.goto("/recipes");
  await button(page, "草稿箱 1").click();
  await button(page, "继续编辑").click();
  await expect(page.getByLabel("菜谱名称")).toHaveValue("糖醋排骨");
  await expect(page.getByLabel("第 1 组用料的名字")).toHaveValue("腌肉");
  await button(page, "返回").click();
  await button(page, "新建").click();
  await expect(page.getByLabel("菜谱名称")).toHaveValue("");
  expect(writes).toHaveLength(1);
});

test("an existing recipe restores an empty title and protects newer changes from another device", async ({ page }) => {
  const { recipes, writes } = await kitchen(page);
  await page.goto("/recipes/soup/edit");
  await page.getByLabel("菜谱名称").clear();
  await page.getByLabel("第 1 步做法").fill("本机未完成");
  await page.goto("/recipes/new");
  await expect(page.getByLabel("第 1 步做法")).toHaveValue("");
  await page.goto("/recipes/soup/edit");
  await expect(page.getByLabel("菜谱名称")).toHaveValue("");
  await expect(page.getByLabel("第 1 步做法")).toHaveValue("本机未完成");
  recipes.set(original.id, { ...original, title: "云端五红汤", updatedAt: "2026-12-27T02:00:00Z" });
  await page.reload();
  await expect(button(page, "完成")).toBeDisabled();
  await expect(page.getByLabel("第 1 步做法")).toHaveValue("本机未完成");
  await page.getByLabel("菜谱名称").fill("本机五红汤");
  await button(page, "使用云端版本").click();
  await expect(page.getByLabel("菜谱名称")).toHaveValue("云端五红汤");
  await page.reload();
  await expect(page.getByLabel("第 1 步做法")).toHaveValue(original.steps[0].text);
  await expect(page.getByText("已恢复上次编辑")).toHaveCount(0);
  expect(writes).toHaveLength(0);
});

test("leaving an existing recipe saves the last keystroke without reverting later detail changes", async ({ page }) => {
  const { writes } = await kitchen(page);
  await page.goto("/recipes/soup");
  await button(page, "编辑菜谱").click();
  await page.getByLabel("心得备注").fill("出锅后加红糖");
  await button(page, "返回").click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({ id: "soup", isDraft: false, note: "出锅后加红糖" });
  await button(page, "设为招牌").click();
  await expect.poll(() => writes.length).toBe(2);
  await button(page, "编辑菜谱").click();
  await expect(button(page, "完成")).toBeDisabled();
  await button(page, "使用云端版本").click();
  await expect(button(page, "取消招牌")).toBeVisible();
  await expect(page.getByLabel("心得备注")).toHaveValue("出锅后加红糖");
  expect(writes).toHaveLength(2);
});

test("deleting a draft detaches it from the new recipe form", async ({ page }) => {
  const { recipes } = await kitchen(page);
  await page.goto("/recipes");
  await button(page, "新建").click();
  await page.getByLabel("菜谱名称").fill("试做");
  await button(page, "返回").click();
  await button(page, "草稿箱 1").click();
  await page.getByRole("link", { name: "试做" }).click();
  await button(page, "删除菜谱").click();
  await page.getByRole("dialog").getByRole("button", { name: "删除菜谱" }).click();
  await button(page, "新建").click();
  await expect(page.getByLabel("菜谱名称")).toHaveValue("");
  await expect(page.getByText("已恢复上次编辑")).toHaveCount(0);
  await expect.poll(() => recipes.size).toBe(1);
});

test("keeping the recovered version writes against the latest server revision only after confirmation", async ({ page }) => {
  const { recipes, writes } = await kitchen(page);
  await page.goto("/recipes/soup/edit");
  await page.getByLabel("菜谱名称").clear();
  await page.getByLabel("第 1 步做法").fill("本机步骤");
  const updatedAt = "2026-12-27T03:00:00Z";
  recipes.set(original.id, { ...original, title: "另一台设备的修改", updatedAt });
  await page.reload();
  await expect(button(page, "完成")).toBeDisabled();
  await page.getByLabel("菜谱名称").fill("本机汤谱");
  await page.reload();
  await expect(button(page, "完成")).toBeDisabled();
  expect(writes).toHaveLength(0);
  await button(page, "用本机内容覆盖").click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({
    id: original.id, title: "本机汤谱", steps: [{ text: "本机步骤" }], ifCurrent: { updatedAt },
  });
});
