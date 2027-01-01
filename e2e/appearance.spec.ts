import { expect, test } from "@playwright/test";

const recipe = {
  id: "soup", title: "花胶海参炖土鸡汤", tags: ["汤"], ingredients: [],
  ingredientBowls: Array.from({ length: 8 }, (_, index) => ({
    id: String(index), name: `辅料${index + 1}`, items: ["姜片 3 片"],
  })),
  steps: [{ stepNo: 1, text: "鸡肉焯水。" }],
};

test.beforeEach(async ({ context }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const event = { id: "dinner", status: "open", title: "晚餐", orderedDishes: [] };
  await context.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await context.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await context.route("**/api/auth/tokens", route => route.fulfill({ json: { ok: true, apiTokens: [] } }));
  await context.route("**/api/events/dinner", route => route.fulfill({ json: { ok: true } }));
  await context.route("**/api/space/snapshot", route => route.fulfill({
    json: { ...session, recipes: [recipe], events: [event] },
  }));
});

test("preview, keyboard selection, system mode and reload keep independent preferences", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  const choice = (name: string) => page.getByRole("radio", { name });
  const html = page.locator("html");
  await expect(choice("青瓷")).toBeChecked();
  await page.getByRole("group", { name: "预览内容" }).getByText("菜本").click();
  await expect(page.locator(".mini-recipes")).toHaveCount(4);
  await expect(choice("青瓷")).toBeChecked();
  await expect(page).toHaveURL(/\/settings$/);

  await choice("青瓷").press("ArrowRight");
  await expect(choice("靛蓝")).toBeChecked();
  await expect(html).toHaveAttribute("data-appearance", "indigo");
  await page.getByRole("button", { name: "深色", exact: true }).click();
  await page.reload();
  await expect(choice("靛蓝")).toBeChecked();
  await expect(html).toHaveClass(/dark/);
  await expect(page.getByRole("button", { name: "深色", exact: true })).toHaveAttribute("aria-pressed", "true");

  const second = await context.newPage();
  await second.goto("/settings");
  await expect(second.getByRole("radio", { name: "靛蓝" })).toBeChecked();
  await second.getByRole("radio", { name: "冰薄荷" }).click();
  await expect(choice("冰薄荷")).toBeChecked();
  await expect(html).toHaveAttribute("data-appearance", "mint");
  await expect(html).toHaveClass(/dark/);
  await second.close();

  await page.getByRole("button", { name: "跟随系统" }).click();
  await expect(html).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveClass(/dark/);
  await expect(choice("冰薄荷")).toBeChecked();
});

test("an unknown saved style falls back without losing the previous dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  await page.evaluate(() => {
    localStorage.setItem("rike.theme", "dark");
    localStorage.setItem("theo.appearance", "unknown");
  });
  await page.reload();
  await expect(page.getByRole("radio", { name: "青瓷" })).toBeChecked();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "跟随系统" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "跟随系统" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("wide kitchen actions stay beside the rail and cook mode has its own contrast", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/recipes/soup");
  const start = page.getByRole("button", { name: "开始跟做" });
  await expect(start).toBeVisible();
  const nav = await page.getByRole("navigation", { name: "主导航" }).boundingBox();
  const left = await start.evaluate(button => button.closest(".safe-bottom-bar")!.getBoundingClientRect().left);
  expect(left).toBe(nav!.width);
  const meta = page.locator('meta[name="theme-color"]');
  const before = await meta.getAttribute("content");
  await start.click();
  await expect(page.locator(".cook-theme")).toHaveCSS("background-color", "rgb(15, 25, 28)");
  await expect(page.getByRole("heading", { name: recipe.title })).toHaveCSS("color", "rgb(242, 247, 248)");
  await expect(meta).toHaveAttribute("content", /^#0f191c$/i);
  await page.getByRole("button", { name: "退出跟做" }).click();
  await expect(start).toBeVisible();
  await expect(meta).toHaveAttribute("content", before!);
});

test.describe("small touch screen", () => {
  test.use({ viewport: { width: 320, height: 735 }, colorScheme: "dark", isMobile: true, hasTouch: true });

  test("every choice fits and the cookbook keeps separate order and reading actions", async ({ page }) => {
    for (const [label, style] of [["靛蓝", "indigo"], ["柚子", "yuzu"], ["冰薄荷", "mint"], ["青瓷", "celadon"]]) {
      await page.goto("/settings");
      await page.getByRole("radio", { name: label }).tap();
      await expect(page.locator("html")).toHaveAttribute("data-appearance", style);
      const settings = page.getByRole("radiogroup", { name: "界面风格" });
      await expect(settings).toBeInViewport({ ratio: 1 });
      expect(await settings.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.getByRole("navigation").getByRole("button", { name: "菜本" }).tap();
      const tile = page.getByRole("article").filter({ hasText: recipe.title });
      await expect(tile).toHaveCSS("flex-direction", style === "indigo" ? "row" : "column");
      const order = tile.getByRole("button", { name: `点 ${recipe.title}` });
      await expect(order).toBeVisible();
      expect((await order.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await order.tap();
      const remove = tile.getByRole("button", { name: `从聚餐移出 ${recipe.title}` });
      await expect(remove).toHaveAttribute("aria-pressed", "true");
      await remove.tap();
      await expect(order).toHaveAttribute("aria-pressed", "false");
      await tile.getByRole("link", { name: recipe.title }).tap();
      await expect(page.getByRole("heading", { name: "用料（8 碗）" })).toBeVisible();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await expect(page.locator("html")).toHaveAttribute("data-appearance", style);
    }
  });
});
