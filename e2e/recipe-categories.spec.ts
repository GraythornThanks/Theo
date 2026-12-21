import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const tags = Array.from({ length: 7 }, (_, i) => `分类 ${i + 1}`);
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({ json: { ...session, tags, recipes: [] } }));
  await page.setViewportSize({ width: 540, height: 360 });
  await page.goto("/recipes");
  await expect(page.getByRole("button", { name: "分类 1", exact: true })).toBeVisible();
});

test("wheel and mouse drag scroll categories without changing the filter", async ({ page }) => {
  const row = page.getByRole("group", { name: /按分类筛选/ });
  const offset = () => row.evaluate(el => el.scrollLeft);
  const first = row.getByRole("button", { name: "分类 1", exact: true });
  await first.click();
  await page.mouse.wheel(0, 80);
  await expect.poll(offset).toBe(80);
  await expect(first).toHaveAttribute("aria-pressed", "true");

  // Finish on the same button to catch an accidental click after dragging.
  const box = (await first.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 15, y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(offset).toBe(95);
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await first.click();
  await expect(first).toHaveAttribute("aria-pressed", "false");
});

test("arrows expose the last action and disappear when all categories fit", async ({ page }) => {
  const left = page.getByRole("button", { name: "向左滚动分类" });
  const right = page.getByRole("button", { name: "向右滚动分类" });
  await expect(left).toBeDisabled();
  await right.click();
  await expect(right).toBeDisabled();
  await expect(page.getByRole("button", { name: "管理分类" })).toBeInViewport({ ratio: 0.99 });

  const row = page.getByRole("group", { name: /按分类筛选/ });
  const top = () => row.evaluate(el => el.getBoundingClientRect().top);
  await row.hover();
  const before = await top();
  await page.mouse.wheel(0, 64);
  await expect.poll(top).toBeLessThan(before);
  await left.click();
  await expect(left).toBeDisabled();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(right).toBeHidden();
  await expect(left).toBeHidden();
});
