import { expect, test } from "@playwright/test";

const session = { authenticated: true, role: "owner", user: { id: "owner", role: "owner" } };
const snapshot = {
  ...session,
  shoppingItems: [{
    id: "ham", standardName: "火腿", category: "蔬果区", checked: false, isStaple: false,
    totalAmount: 20, displayAmount: "20克", unit: "克", sources: ["扬州炒饭"],
  }],
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({ json: snapshot }));
  await page.route("**/api/auth/tokens", route => route.fulfill({ json: { tokens: [] } }));
});

test("existing shopping amounts require a decision, with no addition across units", async ({ page }) => {
  const writes: number[] = [];
  await page.route("**/api/kitchen/shopping/ham", route => {
    writes.push(route.request().postDataJSON().totalAmount);
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/kitchen");
  await expect(page.getByLabel("编辑买菜分区 肉禽蛋")).toBeVisible();
  const field = page.getByLabel("添加一项到清单");
  const add = async (value: string) => {
    await field.fill(value);
    await field.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
  };
  await add("火腿 5克");
  await expect(page.getByRole("dialog")).toContainText("已有 20克");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(field).toHaveValue("火腿 5克");
  expect(writes).toHaveLength(0);
  await add("火腿 5克");
  await page.getByRole("button", { name: "追加到 25克" }).click();
  await expect.poll(() => writes).toEqual([25]);
  await add("火腿 1包");
  await expect(page.getByRole("button", { name: /追加到/ })).toHaveCount(0);
  await page.getByRole("button", { name: "改为 1包" }).click();
  await expect.poll(() => writes).toEqual([25, 1]);
});

test("titles follow in-app navigation and manual sync only confirms a successful refresh", async ({ page }) => {
  await page.goto("/matrix");
  await expect(page).toHaveTitle("四象限矩阵 | Theo");
  const nav = page.getByLabel("主导航", { exact: true });
  for (const [label, title] of [["菜本", "私房菜本"], ["聚餐", "聚餐点菜"], ["采购", "买菜清单"]]) {
    await nav.getByRole("button", { name: new RegExp("^" + label) }).click();
    await expect(page).toHaveTitle(title + " | Theo");
  }
  await page.getByRole("button", { name: /^冰箱 / }).click();
  await expect(page).toHaveTitle("冰箱库存 | Theo");
  await nav.getByRole("button", { name: /设置$/ }).click();
  await expect(page).toHaveTitle("系统设置 | Theo");
  const sync = page.getByRole("button", { name: "立即同步" });
  await page.route("**/api/space/snapshot", route => route.abort(), { times: 1 });
  await sync.click();
  await expect(page.getByText(/无法连接服务器，请检查网络/).first()).toBeVisible();
  await expect(page.getByText("已完成云端同步")).toHaveCount(0);
  await sync.click();
  await expect(page.getByText("已完成云端同步")).toBeVisible();
});

test("backup merge defaults to keeping current records and requires explicit overwrite", async ({ page }) => {
  const flags: boolean[] = [];
  await page.route("**/api/space/import", route => {
    flags.push(route.request().postDataJSON().updateExisting);
    return route.fulfill({ json: { snapshot, counts: { added: 0, kept: 1, updated: 0 } } });
  });
  await page.goto("/settings");
  for (const overwrite of [true, false]) {
    await page.getByRole("button", { name: /^导入备份/ }).click();
    await page.getByLabel("JSON 备份内容").fill('[{"id":"egg","title":"鸡蛋羹"}]');
    const opt = page.getByRole("checkbox", { name: /用备份更新/ });
    await expect(opt).not.toBeChecked();
    if (overwrite) {
      await opt.check();
      await expect(page.getByText(/相同 ID 的记录会被覆盖/)).toBeVisible();
    }
    await page.getByRole("button", { name: overwrite ? "确认覆盖并导入" : "确认导入" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  expect(flags).toEqual([true, false]);
});
