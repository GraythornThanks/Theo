import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

const chicken = "🐔 鸡肉";
const soup = "🥣 汤羹";
const tags = [chicken, soup, "🐷 猪肉", "🐮 牛肉", "🦆 鸭肉", "🐟 鱼", "🦐 虾", "🦀 蟹",
  "🍥 贝螺", "🐸 牛蛙", "🥬 素菜", "🍟 炸物", "🍚 主食", "🥫 酱料", "很长的自定义分类名称"];
const dish = (title: string, tags: string[], isSignature = false) => ({
  id: title, title, tags, isSignature, ingredients: [], ingredientNames: [],
  ingredientBowls: [{ id: "main", name: "主料", items: ["姜 1 片"] }],
  steps: [{ stepNo: 1, text: "放入姜片" }],
});
const recipes = [
  dish("花胶海参炖土鸡汤", [chicken, soup], true),
  dish("姜葱白切鸡", [chicken]),
  dish("莲藕大骨汤", [soup]),
  dish("鲫鱼豆腐汤", [soup, "🐟 鱼"], true),
  ...Array.from({ length: 15 }, (_, i) => dish(`招牌小炒 ${i + 1}`, ["🥬 素菜"])),
];

test.beforeEach(async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const event = { id: "dinner", status: "open", title: "家宴", mealDate: "2027-01-02", orderedDishes: [] };
  await page.addInitScript(() => {
    localStorage.setItem("theo.auth.token", "local-test");
    localStorage.setItem("theo.invite.nickname", "小林");
  });
  await page.route("**/api/auth/session", r => r.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", r => r.fulfill({ json: { ...session, tags, recipes, events: [event] } }));
  await page.route("**/api/invite?*", r => r.fulfill({ json: { ok: true, recipes, tags, event } }));
});

for (const path of ["/recipes", "/events/match", "/invite?eventId=dinner&token=test"]) {
  test(`${path}: tap a name to replace, check boxes to combine categories`, async ({ page }) => {
    await page.goto(path);
    const categories = page.getByRole("group", { name: /按分类筛选/ });
    const name = (tag: string) => categories.getByRole("button", { name: tag, exact: true });
    const check = (tag: string) => categories.getByRole("checkbox", { name: `多选 ${tag}` });
    const dishTitle = (title: string) => page.getByText(title, { exact: true });
    await expect(dishTitle("花胶海参炖土鸡汤")).toBeVisible();
    const box = (await name(chicken).boundingBox())!;
    expect(box.x + box.width).toBeLessThan((await dishTitle("花胶海参炖土鸡汤").boundingBox())!.x);
    expect(box.y).toBeLessThan((await name(soup).boundingBox())!.y);
    expect((await check(soup).boundingBox())!.width).toBeGreaterThanOrEqual(44);
    await name(chicken).tap();
    await expect(check(chicken)).toBeChecked();
    await expect(dishTitle("莲藕大骨汤")).toHaveCount(0);
    await check(soup).tap();
    await expect(check(chicken)).toBeChecked();
    await expect(check(soup)).toBeChecked();
    await expect(dishTitle("姜葱白切鸡")).toHaveCount(0);
    await expect(dishTitle("莲藕大骨汤")).toHaveCount(0);
    await expect(dishTitle("花胶海参炖土鸡汤")).toBeInViewport();
    await name(soup).tap();
    await expect(check(chicken)).not.toBeChecked();
    await expect(dishTitle("莲藕大骨汤")).toBeVisible();
    await check(chicken).tap();
    await check(soup).tap();
    await expect(check(chicken)).toBeChecked();
    await expect(dishTitle("姜葱白切鸡")).toBeVisible();
    await check(chicken).tap();
    await expect(categories.getByRole("button", { name: /^全部/ })).toHaveAttribute("aria-pressed", "true");
    await expect(dishTitle("莲藕大骨汤")).toBeVisible();
  });
}

test("signature, category and keyword filters stay independent in the cookbook", async ({ page }) => {
  await page.goto("/recipes");
  const search = page.getByRole("searchbox");
  const categories = page.getByRole("group", { name: /按分类筛选/ });
  await search.fill("汤");
  await categories.getByRole("button", { name: chicken }).tap();
  await categories.getByRole("checkbox", { name: "多选 招牌" }).tap();
  await expect(page.getByRole("article")).toHaveCount(1);
  await categories.getByRole("button", { name: "招牌" }).tap();
  await expect(page.getByRole("article")).toHaveCount(2);
  await categories.getByRole("button", { name: "全部" }).tap();
  await expect(search).toHaveValue("汤");
  await expect(page.getByRole("article")).toHaveCount(3);
  await page.getByRole("button", { name: "清空筛选" }).tap();
  await expect(search).toHaveValue("");
  await page.getByRole("button", { name: /待收录/ }).tap();
  await expect(categories).toHaveCount(0);
  await page.getByRole("button", { name: /草稿箱/ }).tap();
  await expect(categories).toBeVisible();
});

test("the left list stays put when browsing dishes and changing the filter", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/recipes");
  const categories = page.getByRole("group", { name: /按分类筛选/ });
  const results = page.locator(".category-results");
  const manage = categories.getByRole("button", { name: "管理分类" });
  await manage.scrollIntoViewIfNeeded();
  await expect(manage).toBeInViewport({ ratio: 1 });
  const top = await categories.evaluate(el => el.scrollTop);
  expect(top).toBeGreaterThan(0);
  await page.getByRole("article").last().scrollIntoViewIfNeeded();
  expect(await results.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await categories.getByRole("button", { name: "🥬 素菜" }).tap();
  await expect(page.getByRole("link", { name: "招牌小炒 1", exact: true })).toBeInViewport();
  expect(await categories.evaluate(el => el.scrollTop)).toBe(top);
  await expect(categories.getByRole("button", { name: "全部" })).toBeInViewport({ ratio: 1 });
  for (const column of [categories, results]) {
    expect(await column.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await manage.tap();
  await expect(page).toHaveURL(/\/tags$/);
});

test("short touch screens can reach the last category and dish above fixed actions", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  for (const path of ["/recipes", "/events/match", "/invite?eventId=dinner&token=test"]) {
    await page.goto(path);
    const categories = page.getByRole("group", { name: /按分类筛选/ });
    const lastCategory = categories.getByRole("button").last();
    await lastCategory.scrollIntoViewIfNeeded();
    const lastDish = page.locator(".category-results").getByRole("button").last();
    await lastDish.scrollIntoViewIfNeeded();
    const bar = (await page.locator(".safe-bottom-bar:visible").last().boundingBox())!;
    for (const target of [lastCategory, lastDish]) {
      const box = (await target.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    }
  }
});
