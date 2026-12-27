import { expect, test, type Locator, type Page } from "@playwright/test";

const sugar = {
  rawName: "红糖 1/4 调料勺", standardName: "红糖", amountText: "1/4 调料勺",
  unit: "", amount: null, category: "粮油调味", role: "seasoning",
};
const recipe = {
  id: "prep", title: "五红汤", tags: [],
  ingredientBowls: [
    { id: "a", name: "豆和花生", items: ["红豆 35克", "花生米 1把"] },
    { id: "b", name: "红枣和干果", items: ["红枣 6颗", "枸杞", "桂圆"] },
    { id: "c", name: "调料", items: [sugar.rawName] },
  ],
  ingredients: [sugar],
  steps: [
    { stepNo: 1, text: "放入，洗净。", timerSeconds: 130, heat: "大火转小火", imageFileId: "photo" },
    { stepNo: 2, text: "出锅后放" },
  ],
};

test.use({ viewport: { width: 1200, height: 2100 } });

test.beforeEach(async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({ json: { ...session, recipes: [recipe] } }));
  await page.route("**/api/recipes/prep", route => route.fulfill({ json: { ok: true } }));
  await page.goto("/recipes/prep/edit");
  await expect(page.getByLabel("第 1 步做法")).toHaveValue(recipe.steps[0].text);
});

async function point(locator: Locator, fractionY = 0.5) {
  const rect = (await locator.boundingBox())!;
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height * fractionY };
}

async function drag(page: Page, from: Locator, to: Locator, cancel = false) {
  const start = await point(from);
  const end = await point(to, 0.2);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y + 9);
  await page.mouse.move(end.x, end.y, { steps: 10 });
  if (cancel) await page.keyboard.press("Escape");
  await page.mouse.up();
}

test("moving rows, inserting a bowl at the caret and appending a single name survive autosave", async ({ page }) => {
  const peanut = page.getByLabel("拖动食材「花生米」");
  const second = page.getByLabel("红枣和干果：第 2 样");
  await drag(page, peanut, second, true);
  await expect(second).toHaveValue("枸杞");
  await drag(page, peanut, second);
  await expect(second).toHaveValue("花生米 1把");
  await expect(page.getByLabel("豆和花生：第 2 样")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const step = page.getByLabel("第 1 步做法");
  await step.focus();
  await step.evaluate((node: HTMLTextAreaElement) => node.setSelectionRange(2, 2));
  await drag(page, page.getByLabel(/拖动「红枣和干果」/), step);
  const text = "放入红枣、花生米、枸杞、桂圆，洗净。";
  await expect(step).toHaveValue(text);
  const saved = page.waitForRequest(request => request.url().endsWith("/api/recipes/prep")
    && request.method() === "PUT" && request.postDataJSON().steps[1].text === "出锅后放红糖");
  await drag(page, page.getByLabel("拖动食材「红糖」"), page.getByLabel("第 2 步做法"));
  await expect(page.getByLabel("第 2 步做法")).toHaveValue("出锅后放红糖");
  const body = (await saved).postDataJSON();
  expect(body.ingredientBowls.map((b: { items: string[] }) => b.items)).toEqual([
    ["红豆 35克"], ["红枣 6颗", "花生米 1把", "枸杞", "桂圆"], [sugar.rawName],
  ]);
  expect(body.ingredients).toContainEqual(sugar);
  expect(body.steps[0]).toEqual({ ...recipe.steps[0], text });
});

test("the same handles still reorder ingredients, bowls and steps separately", async ({ page }) => {
  const first = page.getByLabel("红枣和干果：第 1 样");
  await drag(page, page.getByLabel("拖动食材「桂圆」"), first);
  await expect(first).toHaveValue("桂圆");
  await drag(page, page.getByLabel(/拖动「豆和花生」/), first);
  await expect(page.getByLabel("第 1 组用料的名字")).toHaveValue("红枣和干果");
  await drag(page, page.getByLabel(/拖动第 1 步/), page.getByLabel("第 2 步做法"));
  await expect(page.getByLabel("第 1 步做法")).toHaveValue("出锅后放");
  await expect(page.getByLabel("第 2 步做法")).toHaveValue("放入，洗净。");
});

test.describe("touchscreen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 780 } });

  test("sauce visibility follows categories until overridden and can be reset", async ({ page }) => {
    const toggle = page.getByRole("switch", { name: "在好友点菜页显示" });
    const writes: Array<boolean | null> = [];
    page.on("request", req => {
      if (req.method() === "PUT" && req.url().endsWith("/api/recipes/prep")) {
        writes.push(req.postDataJSON().showOnMenu);
      }
    });
    await expect(toggle).toBeChecked();
    await page.getByRole("button", { name: "选分类" }).tap();
    const category = page.getByRole("group", { name: "分类" });
    await category.getByRole("button", { name: /酱料/ }).tap();
    await expect(toggle).not.toBeChecked();
    await expect(page.getByText("纯酱料默认隐藏")).toBeVisible();
    const second = category.getByRole("button", { name: /主食/ });
    await second.tap();
    await expect(toggle).toBeChecked();
    await second.tap();
    await expect(toggle).not.toBeChecked();
    await page.getByRole("button", { name: "选好了" }).tap();
    await toggle.tap();
    await expect.poll(() => writes.at(-1)).toBe(true);
    await page.getByRole("button", { name: "恢复默认" }).tap();
    await expect(toggle).not.toBeChecked();
    await page.getByRole("button", { name: "完成", exact: true }).tap();
    await expect.poll(() => writes.at(-1)).toBeNull();
    await expect(page.getByRole("heading", { name: "五红汤" })).toBeVisible();
    await expect(toggle).not.toBeChecked();
    await toggle.tap();
    await expect.poll(() => writes.at(-1)).toBe(true);
    await toggle.tap();
    await expect.poll(() => writes.at(-1)).toBe(false);
    await page.getByRole("button", { name: "返回菜本" }).tap();
    await expect(page.getByText("点菜页隐藏")).toBeVisible();
    await expect(page.getByRole("button", { name: "点 五红汤" })).toBeVisible();
  });

  test("touch drag moves a row, and a tap can move it back or insert a bowl over a selection", async ({ page }) => {
    const handle = page.getByLabel("拖动食材「花生米」");
    await handle.evaluate(el => el.scrollIntoView({ block: "center" }));
    const second = page.getByLabel("红枣和干果：第 2 样");
    const session = await page.context().newCDPSession(page);
    const moved = page.waitForResponse(r => r.url().endsWith("/api/recipes/prep") && r.request().method() === "PUT");
    const start = await point(handle);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...start, y: start.y + 12 }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [await point(second, 0.2)] });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(second).toHaveValue("花生米 1把");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // Let the drag finish and verify its autosave before starting a separate tap.
    expect((await moved).request().postDataJSON().ingredientBowls[1].items[1]).toBe("花生米 1把");
    await handle.tap();
    await page.getByRole("dialog").getByRole("button", { name: "豆和花生" }).tap();
    await expect(page.getByLabel("豆和花生：第 2 样")).toHaveValue("花生米 1把");

    const step = page.getByLabel("第 1 步做法");
    await step.evaluate(el => el.scrollIntoView({ block: "center" }));
    await step.selectText();
    await page.getByRole("button", { name: "用料", exact: true }).first().tap();
    await page.getByRole("dialog").getByRole("button", { name: /豆和花生/ }).tap();
    await expect(step).toHaveValue("红豆、花生米");
    await expect(page.getByLabel("豆和花生：第 1 样")).toHaveValue("红豆 35克");
  });
});

test("a detected timer does not move the add-step button during a click", async ({ page }) => {
  await expect(page).toHaveTitle("五红汤 · 编辑菜谱 | Theo");
  await page.getByLabel("第 2 步做法").fill("干贝泡水后上锅蒸20分钟。");
  await page.getByRole("button", { name: "再加一步" }).click();
  await expect(page.getByLabel("第 3 步做法")).toBeVisible();
  const timer = page.getByRole("button", { name: "设置倒计时" }).nth(1);
  await expect(timer).toHaveText("20分钟");
  await expect(timer).toHaveAttribute("aria-expanded", "false");
  await timer.click();
  await expect(timer).toHaveAttribute("aria-expanded", "true");
});
