import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 }, colorScheme: "dark" });

test("the host sees the reason and priority of dietary warnings for each ordered dish", async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const recipes = [
    { id: "ginger", title: "家烧带鱼", items: ["带鱼", "生姜 2片"] },
    { id: "oil", title: "凉拌茄子", items: ["山胡椒油 1勺", "蚝油 1勺"] },
    { id: "name", title: "木姜子油拌豆腐", items: ["豆腐"] },
  ].map(({ id, title, items }) => ({
    id, title, ingredientBowls: [{ id: "b", name: "主料", items }],
    tags: [], steps: [], ingredients: [],
  }));
  const event = {
    id: "dinner", status: "open", title: "周末聚餐", mealDate: "2026-12-26", mealSlot: "晚餐", headcount: 3,
    orderedDishes: recipes.map(r => ({ recipeId: r.id, portions: 1, orderedBy: "小林" })),
    guestTaboos: ["小林：海鲜过敏"],
  };
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", r => r.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", r => r.fulfill({
    json: { ...session, recipes, events: [event], friendTaboos: ["阿明：木姜子油"] },
  }));
  await page.goto("/events");

  const confirmed = page.getByRole("alert", { name: "明确忌口" });
  await expect(confirmed).toContainText("2 道菜碰到了朋友的忌口");
  await expect(confirmed.getByRole("listitem").filter({ hasText: "家烧带鱼" })).toHaveText(/小林.*海鲜过敏.*带鱼/);
  await expect(confirmed).not.toContainText("生姜");
  await expect(confirmed).toContainText("阿明 · 木姜子油（用料有山胡椒油）");
  const review = page.getByRole("status", { name: "用料待确认" });
  await expect(review).toContainText("2 道菜需要确认用料");
  await expect(review).toContainText("请核对蚝油的配料");
  await expect(review).toContainText("菜名提到木姜子油");
  const row = (name: string) => page.getByRole("listitem").filter({ has: page.getByRole("button", { name, exact: true }) });
  await expect(row("凉拌茄子").getByText("忌口", { exact: true })).toBeVisible();
  await expect(row("凉拌茄子")).not.toContainText("待确认");
  await expect(row("木姜子油拌豆腐").getByText("待确认", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
