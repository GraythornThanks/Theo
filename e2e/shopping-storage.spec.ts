import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test("changing pantry starches updates requirements without an extra generic jar", async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const names = ["淀粉", "土豆淀粉"];
  const shoppingItems = names.map(standardName => ({
    id: "shop-" + standardName, standardName, category: "粮油调味", checked: false,
    isStaple: false, displayAmount: "1勺", sources: ["炒肉"], unit: "勺",
  }));
  const recipes = [{
    id: "dish", title: "炒肉", tags: [], steps: [], ingredientBowls: [],
    ingredients: names.map(standardName => ({ standardName, rawName: standardName, role: "seasoning" })),
  }];
  const events = [{ id: "dinner", title: "晚餐", status: "open", orderedDishes: [{ recipeId: "dish" }] }];
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({
    json: { ...session, recipes, events, shoppingItems, pantryStaples: ["面粉"] },
  }));
  await page.route("**/api/kitchen/**", route => {
    if (!route.request().url().endsWith("/put-away")) return route.fulfill({ json: { ok: true } });
    expect(route.request().postDataJSON()).toMatchObject({
      destination: "pantry", starchType: "红薯淀粉", itemIds: ["shop-淀粉"],
    });
    return route.fulfill({ json: { ok: true, stockedIds: ["shop-淀粉"], fridgeItems: [] } });
  });
  await page.goto("/kitchen?tab=shopping");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const shelf = page.getByRole("button", { name: /^家里的调料/ });
  await shelf.tap();
  await button("增删家里调料").tap();
  await button("玉米淀粉").tap();
  await expect(button("玉米淀粉")).toHaveAttribute("aria-pressed", "true");
  await expect(button("土豆淀粉")).toHaveAttribute("aria-pressed", "false");
  await button("完成增删调料").tap();
  await expect(button("补买 玉米淀粉")).toBeVisible();
  await expect(button("补买 淀粉")).toHaveCount(0);
  await button("关闭").tap();
  await expect(button("入库 淀粉")).toHaveCount(0);
  await expect(button("入库 土豆淀粉")).toBeVisible();
  await shelf.tap();
  await button("增删家里调料").tap();
  await button("玉米淀粉").tap();
  await button("关闭").tap();
  await button("入库 淀粉").tap();
  await page.getByRole("menuitem", { name: "红薯淀粉" }).tap();
  await expect(button("入库 淀粉")).toHaveCount(0);
  await expect(button("入库 土豆淀粉")).toBeVisible();
  await shelf.tap();
  await expect(button("补买 红薯淀粉")).toBeVisible();
  await expect(button("补买 淀粉")).toHaveCount(0);
});

test("quick storage moves only the chosen food and supports both batch destinations", async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  let shoppingItems = ["木姜子油", "牛腩", "鸡蛋", "厨房纸", "辣椒油", "生抽"].map((standardName, index) => ({
    id: String(index), standardName, category: "待买", isStaple: false,
    checked: index >= 2 && index <= 3, nonStockable: index === 3,
    displayAmount: index === 1 ? "500g" : "1份", sources: ["这周的聚餐"],
  }));
  const fridgeItems: { id: string; standardName: string; zone: string; note: string }[] = [];
  const pantryStaples = ["生抽"];
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({
    json: { ...session, shoppingItems, fridgeItems, pantryStaples },
  }));
  await page.route("**/api/kitchen/shopping/*", route => {
    const request = route.request();
    const body = request.postDataJSON();
    if (request.method() === "PUT") {
      shoppingItems = shoppingItems.map(item => item.id === body.id ? body : item);
      return route.fulfill({ json: { ok: true } });
    }
    expect(request.url()).toMatch(/\/shopping\/put-away$/);
    const selected = shoppingItems.filter(item => body.itemIds.includes(item.id));
    for (const item of selected) {
      const name = item.standardName;
      expect(item.nonStockable).toBe(false);
      if (body.destination === "pantry") {
        if (!pantryStaples.includes(name)) pantryStaples.push(name);
      } else {
        fridgeItems.push({
          id: body.fridgeIds[name], standardName: name, zone: body.zoneOverrides[name], note: item.displayAmount,
        });
      }
    }
    shoppingItems = shoppingItems.filter(item => !selected.includes(item));
    return route.fulfill({ json: { ok: true, stockedIds: body.itemIds, shoppingItems, fridgeItems, pantryStaples } });
  });

  await page.goto("/kitchen?tab=shopping");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(button("入库 厨房纸")).toHaveCount(0);
  await button("入库 木姜子油").tap();
  await page.getByRole("menuitem", { name: /加入调料架/ }).tap();
  await expect(button("入库 木姜子油")).toHaveCount(0);
  await expect(page.getByText("已勾选 2 样")).toBeVisible();
  await button("家里的调料").tap();
  await expect(page.getByRole("dialog").getByRole("button", { name: "补买 木姜子油" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).tap();

  await button("入库 牛腩").tap();
  await expect(page.getByRole("menuitem", { name: /冷冻/ })).toContainText("推荐");
  await page.getByRole("menuitem", { name: /冷藏/ }).tap();
  await expect(button("入库 牛腩")).toHaveCount(0);
  await button("放入冰箱").tap();
  await expect(button("入库 鸡蛋")).toHaveCount(0);
  await button("查看用量和来源 厨房纸").tap();
  await expect(page.getByRole("dialog")).toContainText("这周的聚餐");
  await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).tap();
  await expect(button("改为待买 厨房纸")).toHaveAttribute("aria-pressed", "true");
  await button("标记已买 辣椒油").tap();
  await button("标记已买 生抽").tap();
  await button("加入调料架").tap();
  await expect(button("入库 辣椒油")).toHaveCount(0);
  expect(pantryStaples).toEqual(["生抽", "木姜子油", "辣椒油"]);
  await button("冰箱 2").tap();
  const cold = page.getByRole("region", { name: "冷藏" });
  await expect(cold).toContainText("牛腩");
  await expect(cold).toContainText("500g");
  await expect(cold).toContainText("鸡蛋");
  await expect(cold).not.toContainText("厨房纸");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a guest order refreshes a purchase preview and undo affects only the top-up", async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const recipes = [500, 200].map((amount, i) => ({
    id: String(i), title: i ? "炒牛肉" : "炖牛肉", tags: [], steps: [], ingredientBowls: [],
    ingredients: [{ standardName: "牛肉", rawName: "牛肉", amount, unit: "g", category: "肉禽蛋" }],
  }));
  const receipt = {
    id: "shop-牛肉", standardName: "牛肉", category: "肉禽蛋", checked: true, isStaple: false,
    totalAmount: 500, unit: "g", displayAmount: "500g", sources: ["炖牛肉"],
    plan: { eventId: "meal", demand: "500g" },
  };
  const dishes = [{ recipeId: "0", portions: 1, orderedBy: "我" }];
  let revision = 1;
  const writes: unknown[] = [];
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot*", route => {
    const since = new URL(route.request().url()).searchParams.get("since");
    return route.fulfill({ json: Number(since) === revision ? { unchanged: true, revision } : {
      ...session, revision, recipes, shoppingItems: [receipt],
      events: [{ id: "meal", title: "晚餐", status: "open", orderedDishes: dishes }],
    } });
  });
  await page.route("**/api/kitchen/shopping/reconcile", route => {
    writes.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/kitchen?tab=shopping");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("从聚餐重算").tap();
  await expect(page.getByRole("dialog")).toContainText("已满足 1 样");
  dishes.push({ recipeId: "1", portions: 1, orderedBy: "朋友" });
  revision++;
  await expect(button("更新预览")).toBeVisible({ timeout: 10_000 });
  await expect(button("确认更新")).toHaveCount(0);
  await button("更新预览").tap();
  const dialog = page.getByRole("dialog");
  for (const detail of ["菜谱需 700g", "已买 500g", "200g", "炒牛肉", "炖牛肉"]) {
    await expect(dialog).toContainText(detail);
  }
  await button("确认更新").tap();
  await expect(button("标记已买 牛肉")).toBeVisible();
  await expect(button("改为待买 牛肉")).toBeVisible();
  await button("撤销").tap();
  await expect(button("标记已买 牛肉")).toHaveCount(0);
  await expect(button("改为待买 牛肉")).toBeVisible();
  const topUp = expect.objectContaining({ checked: false, displayAmount: "200g" });
  await expect.poll(() => writes).toEqual([
    [{ before: null, after: topUp }],
    [{ before: topUp, after: null }],
  ]);
});
