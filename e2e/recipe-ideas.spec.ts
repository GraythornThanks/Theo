import { test, expect, type Page, type Locator } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 } });

test.beforeEach(async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const rows = new Map<string, object>();
  rows.set("fish", { id: "fish", title: "松鼠桂鱼", tags: [], ingredients: [], ingredientBowls: [], steps: [{ stepNo: 1, text: "炸鱼" }] });
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", r => r.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", r => r.fulfill({ json: { ...session, recipes: [...rows.values()] } }));
  await page.route("**/api/recipes/*", r => {
    const req = r.request();
    const id = req.url().split("/").pop()!;
    if (req.method() === "DELETE") rows.delete(id);
    else rows.set(id, req.postDataJSON());
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/recipes");
  await page.getByRole("button", { name: "待收录 0" }).click();
});

async function quick(page: Page, name: string) {
  const input = page.getByLabel("快速添加菜名");
  await input.fill(name);
  await input.press("Enter");
  await expect(input).toHaveValue("");
}

test("quick entry, duplicate warning, details and finishing the same saved draft", async ({ page }) => {
  await expect(page.getByLabel("随机抽一道菜")).toHaveCount(0);
  const input = page.getByLabel("快速添加菜名");
  await input.fill("松鼠 桂鱼");
  await expect(page.getByText(/菜本」已有/)).toBeVisible();
  await input.press("Enter");
  await page.getByRole("button", { name: "取消" }).click();
  await quick(page, "广东脆皮烧肉");
  await expect(input).toBeFocused();
  await page.getByText("广东脆皮烧肉", { exact: true }).click();
  await page.getByLabel("来源（选填）").fill("老饭骨");
  await page.getByLabel("参考链接（选填）").fill("javascript:alert(1)");
  await expect(page.getByRole("button", { name: "保存", exact: true })).toBeDisabled();
  await page.getByLabel("参考链接（选填）").fill("https://example.org/dish");
  await page.getByLabel("备注（选填）").fill("重点学习脆皮处理");
  await page.route("**/api/media", r => r.fulfill({ json: { ok: true, url: "/api/media/" + "a".repeat(64) + ".jpg" } }));
  await page.route("**/api/media/*.jpg", r => r.fulfill({ path: "public/pwa-192.png" }));
  await page.getByLabel("选择参考图").setInputFiles("public/pwa-192.png");
  await expect(page.getByRole("img", { name: "参考图缩略图" })).toBeVisible();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByRole("button", { name: "学会了" }).click();
  await expect(page.getByRole("button", { name: "草稿箱 0" })).toBeVisible();
  await page.getByRole("button", { name: "录入", exact: true }).click();
  await expect(page.getByLabel("菜谱名称")).toHaveValue("广东脆皮烧肉");
  await expect(page.getByRole("link", { name: "参考链接" })).toHaveAttribute("href", "https://example.org/dish");
  await expect(page.getByPlaceholder("心得备注（选填）")).toHaveValue("重点学习脆皮处理");
  await page.getByRole("button", { name: "查看参考图" }).click();
  await expect(page.getByRole("img", { name: "菜谱参考图" })).toBeVisible();
  await page.keyboard.press("Escape");
  const step = "先烫皮，再擦干。";
  const written = page.waitForResponse(r => r.request().method() === "PUT" && r.request().postDataJSON().steps[0]?.text === step);
  await page.getByLabel("第 1 步做法").fill(step);
  await page.getByRole("button", { name: "返回", exact: true }).click();
  await written;
  await expect(page.getByRole("button", { name: "继续录入" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "草稿箱 1" }).click();
  await page.getByRole("link", { name: "广东脆皮烧肉" }).click();
  await expect(page.getByLabel("第 1 步做法")).toHaveValue(step);
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await expect(page.getByRole("heading", { name: "广东脆皮烧肉" })).toBeVisible();
  await expect(page.getByText("来源 · 老饭骨")).toBeVisible();
  await page.getByRole("button", { name: "返回菜本" }).click();
  for (const name of ["菜谱 2", "待收录 0", "草稿箱 0"]) {
    await expect(page.getByRole("button", { name })).toBeVisible();
  }
});

async function drag(page: Page, source: Locator, dest: Locator) {
  const a = (await source.boundingBox())!;
  const b = (await dest.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 9);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.25, { steps: 10 });
  await page.mouse.up();
}

test("reorder, drag into an empty group, search and remove", async ({ page }) => {
  for (const name of ["惠灵顿牛排", "梅菜扣肉", "葱爆海参"]) await quick(page, name);
  const learn = page.getByRole("region", { name: "想学" });
  const record = page.getByRole("region", { name: "待录入" });
  const handle = page.getByLabel("拖动「惠灵顿牛排」");
  await drag(page, handle, learn.getByRole("listitem").first());
  await expect(learn.getByRole("listitem").first()).toContainText("惠灵顿牛排");
  await drag(page, handle, record);
  await expect(record.getByRole("listitem")).toContainText("惠灵顿牛排");
  await page.getByLabel("搜索菜谱").fill("梅菜");
  await expect(learn.getByRole("listitem")).toHaveCount(1);
  await page.getByLabel("清空搜索").click();
  await page.getByLabel("更多操作「梅菜扣肉」").click();
  await page.getByRole("button", { name: "删除", exact: true }).click();
  await page.getByRole("button", { name: "确认删除" }).click();
  await expect(page.getByRole("button", { name: "待收录 2" })).toBeVisible();
  await expect(page.getByText("梅菜扣肉")).toHaveCount(0);
});

test.describe("mobile capture", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 780 } });

  test("record directly, drag by touch and resume via the menu", async ({ page }) => {
    await page.getByRole("button", { name: "新建" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "待录入" }).tap();
    await dialog.getByPlaceholder("输入菜名", { exact: true }).fill("梅菜扣肉");
    await dialog.getByLabel("备注（选填）").fill("上次做过，记得减少糖量");
    await dialog.getByRole("button", { name: "保存" }).tap();
    await page.getByLabel("快速添加到").selectOption("record");
    await quick(page, "葱爆海参");
    await page.getByLabel("快速添加到").selectOption("learn");
    await quick(page, "广东脆皮烧肉");
    await quick(page, "惠灵顿牛排");
    const learn = page.getByRole("region", { name: "想学" });
    const record = page.getByRole("region", { name: "待录入" });
    const handle = page.getByLabel("拖动「广东脆皮烧肉」");
    const start = (await handle.boundingBox())!;
    const dest = (await record.getByRole("listitem").first().boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const x = start.x + 10, y = start.y + 10;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y+12 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: dest.y + 8 }] });
    const saved = page.waitForResponse(r => r.request().method() === "PUT" &&
      r.request().postDataJSON().title === "广东脆皮烧肉" && r.request().postDataJSON().idea.group === "record");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(learn.getByRole("listitem")).toHaveCount(1);
    await expect(record.getByRole("listitem").first()).toContainText("广东脆皮烧肉");
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
    await saved;
    await page.reload();
    await page.getByRole("button", { name: "待收录 4" }).tap();
    await expect(record.getByRole("listitem").first()).toContainText("广东脆皮烧肉");
    await page.getByLabel("更多操作「惠灵顿牛排」").tap();
    await page.getByRole("button", { name: "开始录入" }).tap();
    await expect(page.getByLabel("菜谱名称")).toHaveValue("惠灵顿牛排");
    await page.getByRole("button", { name: "返回", exact: true }).tap();
    await expect(learn.getByRole("button", { name: "继续录入" })).toBeVisible();
  });
});
