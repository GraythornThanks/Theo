import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 }, colorScheme: "dark", isMobile: true, hasTouch: true });

const recipes = [{ id: "dish", title: "蒜蓉白玉丝瓜", tags: [], steps: [], ingredientBowls: [], ingredients: [] }];
const event = {
  id: "dinner", status: "open", title: "新年第一聚", mealDate: "2027-01-01", mealSlot: "晚餐", headcount: 2,
  orderedDishes: [{ recipeId: "dish", portions: 1, orderedBy: "主理人" }],
};

test("a previously ordered dish credits 李娃 in the meal and note editor", async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", r => r.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", r => r.fulfill({ json: { ...session, recipes, events: [event] } }));
  await page.goto("/events");
  await expect(page.getByText("李娃点的", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "加备注" }).tap();
  await expect(page.getByLabel("点菜人")).toHaveValue("李娃");
});

test("an invite keeps guest names separate from the host on menu cards and order review", async ({ page }) => {
  const dish = { ...event.orderedDishes[0], orderedBy: "主理人、小林" };
  await page.route("**/api/invite?*", r => r.fulfill({
    json: { ok: true, recipes, event: { ...event, orderedDishes: [dish] } },
  }));
  await page.goto("/invite?eventId=dinner&token=test");
  await page.getByLabel("你的昵称").fill("李娃");
  await page.getByRole("button", { name: "开始点菜" }).tap();
  await expect(page.getByText("这个昵称已保留，请换一个")).toBeVisible();
  await page.getByLabel("你的昵称").fill("小林");
  await page.getByRole("button", { name: "开始点菜" }).tap();
  await expect(page.getByText("已点：李娃、小林")).toBeVisible();
  await expect(page.getByRole("button", { name: "我点了" })).toBeVisible();
  await page.getByRole("button", { name: /已点菜单/ }).tap();
  await expect(page.getByRole("dialog")).toContainText("李娃、小林点的");
});
