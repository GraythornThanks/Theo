import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 751 } });

test("swiping past the last recipe step and back keeps the page in place", async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const recipe = {
    id: "rice", title: "扬州炒饭", tags: [], ingredients: [], ingredientBowls: [],
    steps: Array.from({ length: 12 }, (_, i) => ({
      stepNo: i + 1, text: "放入配菜和米饭，慢慢淋入高汤，边加边炒，翻炒均匀。",
    })),
  };
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({ json: { ...session, recipes: [recipe] } }));
  await page.goto("/recipes/rice");

  const last = page.getByRole("region", { name: /步骤/ }).getByRole("listitem").last();
  await last.evaluate(el => el.scrollIntoView({ block: "start" }));
  await expect(last).toBeInViewport({ ratio: 1 });

  const cdp = await page.context().newCDPSession(page);
  async function swipe(from: number, to: number) {
    const point = (y: number) => [{ x: 180, y }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point((from + to) / 2) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(to) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  await swipe(560, 260);
  await swipe(180, 560);
  await expect(last).not.toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
  await expect(page.getByRole("button", { name: "开始跟做" })).toBeInViewport({ ratio: 1 });
});
