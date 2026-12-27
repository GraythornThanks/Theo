import { expect, test, type Page } from "@playwright/test";
import type { QuickNote } from "../src/types/notes";
import type { Recipe } from "../src/types/kitchen";
import type { Task } from "../src/types/planner";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function workspace(page: Page) {
  const session = { authenticated: true, role: "owner", user: { id: "owner", role: "owner" } };
  const notes = new Map<string, QuickNote>();
  const recipes: Recipe[] = [];
  const tasks: Task[] = [];
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({
    json: { ...session, notes: [...notes.values()], recipes, plannerTasks: tasks },
  }));
  await page.route("**/api/notes/*", route => {
    const request = route.request();
    const id = request.url().split("/").pop()!;
    const { ifCurrent, ...note } = request.postDataJSON();
    const current = notes.get(id);
    if (ifCurrent?.version !== current?.version) {
      return route.fulfill({ status: 409, json: { code: "EDIT_CONFLICT", current } });
    }
    if (request.method() === "DELETE") notes.delete(id);
    else notes.set(id, note);
    return route.fulfill({ json: { ok: true, note } });
  });
  await page.route("**/api/recipes/*", route => {
    const recipe = route.request().postDataJSON();
    recipes.push(recipe);
    return route.fulfill({ json: { ok: true, recipe } });
  });
  await page.route("**/api/planner/tasks/*", route => {
    tasks.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  return { notes, recipes, tasks };
}

const raw = "山药乌鸡汤\n上汽后蒸 2 小时\nhttps://example.org/recipe。";

test("organizes a note without removing or publishing the original", async ({ page }) => {
  const { notes, tasks, recipes } = await workspace(page);
  await page.goto("/notes");
  const field = page.getByLabel("随手记正文");
  await field.fill(raw);
  await field.press("Control+Enter");
  await expect.poll(() => notes.size).toBe(1);
  await expect(page.getByRole("link", { name: "https://example.org/recipe" })).toHaveAttribute("href", "https://example.org/recipe");
  const dialog = page.getByRole("dialog");
  for (const target of ["待办", "日历事件", "菜谱草稿", "想学的菜", "物品记录"]) {
    await button(page, "转为").click();
    await page.getByRole("menuitem", { name: target }).click();
    await expect(dialog).toBeVisible();
    if (target === "日历事件") {
      await dialog.getByLabel("日期").fill("2027-01-12");
      await dialog.getByLabel("时间").fill("12:30");
    }
    if (target === "物品记录") {
      await dialog.getByLabel("物品名称").fill("汤盅");
      await dialog.getByLabel("存放位置").fill("橱柜");
      await dialog.getByLabel("价格").fill("39.50");
    }
    await button(page, "确认保存").click();
    await expect(dialog).toBeHidden();
  }
  await expect.poll(() => [...notes.values()][0]?.item?.location).toBe("橱柜");
  expect(tasks).toMatchObject([
    { kind: "todo", title: "山药乌鸡汤", notes: raw },
    { kind: "event", date: "2027-01-12", time: "12:30", notes: raw },
  ]);
  expect(recipes).toMatchObject([
    { isDraft: true, title: "山药乌鸡汤", note: raw, steps: [] },
    { isDraft: true, idea: { group: "learn", url: "https://example.org/recipe" }, note: raw },
  ]);
  expect(recipes[0].coverImage).toBeFalsy();
  await page.reload();
  await button(page, "物品").click();
  await page.getByLabel("搜索随手记").fill("汤盅 橱柜");
  await expect(page.getByRole("article")).toContainText("上汽后蒸");
  await expect(page.getByRole("article")).toContainText("39.50");
});

test("a conflicting edit requires a choice and does not silently overwrite the other device", async ({ page }) => {
  const { notes } = await workspace(page);
  await page.goto("/notes");
  await page.getByLabel("随手记正文").fill("灵感");
  await button(page, "保存").click();
  await expect.poll(() => notes.size).toBe(1);
  await button(page, "编辑随手记").click();
  const note = [...notes.values()][0];
  notes.set(note.id, { ...note, version: "otherDevice", text: "外出买菜" });
  await page.getByRole("dialog").getByLabel("随手记正文").fill("买水果");
  await button(page, "保存修改").click();
  await expect(button(page, "采用云端")).toBeVisible();
  expect(notes.get(note.id)?.text).toBe("外出买菜");
  await button(page, "采用云端").click();
  await expect(page.getByRole("article")).toContainText("外出买菜");
});

test.describe("phone", () => {
  test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });

  test("composer survives navigation and supports photos, tags, filters and guarded deletion", async ({ page }) => {
    const { notes } = await workspace(page);
    await page.goto("/tasks");
    await button(page, "随手记").tap();
    const field = page.getByLabel("随手记正文");
    await field.fill(raw);
    await button(page, "添加标签").tap();
    await page.getByLabel("标签", { exact: true }).fill("菜谱，灵感 #菜谱");
    await page.locator('input[type="file"]').setInputFiles("public/pwa-192.png");
    await expect(button(page, "移除图片 1")).toBeVisible();
    await button(page, "切换到厨房").tap();
    await button(page, "随手记").tap();
    await expect(field).toHaveValue(raw);
    await expect(page.getByLabel("标签", { exact: true })).toHaveValue("菜谱 灵感");
    await expect(button(page, "移除图片 1")).toBeVisible();
    await button(page, "保存").tap();
    await expect.poll(() => notes.size).toBe(1);
    await expect(field).toHaveValue("");
    const card = page.getByRole("article");
    await card.getByRole("button", { name: "置顶", exact: true }).tap();
    await expect.poll(() => [...notes.values()][0]?.pinned).toBe(true);
    await page.reload();
    await expect(field).toHaveValue("");
    await expect(page.getByRole("navigation")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await button(page, "图片").tap();
    await button(page, "查看图片 1").tap();
    await expect(page.getByAltText("随手记原图")).toBeVisible();
    await button(page, "关闭").tap();
    await button(page, "#菜谱").tap();
    await expect(page.getByLabel("按标签筛选")).toHaveText("菜谱");
    await page.getByLabel("搜索随手记").fill("烤鱼");
    await expect(card).toHaveCount(0);
    await button(page, "清除筛选").tap();
    await button(page, "删除随手记").tap();
    await button(page, "取消").tap();
    await expect(card).toHaveCount(1);
    await button(page, "删除随手记").tap();
    await button(page, "确认删除").tap();
    await expect.poll(() => notes.size).toBe(0);
    await expect(page.getByText("还没有随手记")).toBeVisible();
  });
});

test("an edit stays open when the server removes its card and can be explicitly restored", async ({ page }) => {
  const { notes } = await workspace(page);
  await page.goto("/notes");
  await page.getByLabel("随手记正文").fill("备忘");
  await button(page, "保存").click();
  await expect.poll(() => notes.size).toBe(1);
  await button(page, "编辑随手记").click();
  const input = page.getByRole("dialog").getByLabel("随手记正文");
  await input.fill("没写完的内容");
  notes.clear();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator("article")).toHaveCount(0);
  await expect(input).toHaveValue("没写完的内容");
  await button(page, "保存修改").click();
  await button(page, "保留本机").click();
  await expect.poll(() => [...notes.values()][0]?.text).toBe("没写完的内容");
});

test("an older server cannot silently discard a note and the local draft survives the upgrade", async ({ page }) => {
  const { notes } = await workspace(page);
  const legacy = (route: import("@playwright/test").Route) => route.fulfill({
    json: { authenticated: true, role: "owner", user: { id: "owner", role: "owner" } },
  });
  await page.route("**/api/space/snapshot", legacy);
  await page.goto("/notes");
  await page.getByLabel("随手记正文").fill("待更新后同步");
  await expect(button(page, "保存")).toBeDisabled();
  await page.unroute("**/api/space/snapshot", legacy);
  await page.reload();
  await expect(page.getByLabel("随手记正文")).toHaveValue("待更新后同步");
  await button(page, "保存").click();
  await expect.poll(() => notes.size).toBe(1);
});
