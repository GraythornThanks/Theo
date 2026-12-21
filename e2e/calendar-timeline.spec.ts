import { expect, test } from "@playwright/test";

test("timeline ignores the old fortnight preference and pages by week across New Year", async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  await page.clock.setFixedTime(new Date("2026-12-23T12:00:00+08:00"));
  await page.addInitScript(() => {
    localStorage.setItem("theo.auth.token", "local-test");
    localStorage.setItem("theo.planner.ui.v1", JSON.stringify({ calView: "timeline", tlSpan: 14 }));
  });
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({ json: { ...session, plannerTasks: [] } }));
  await page.goto("/calendar");

  const heading = page.getByRole("heading", { level: 1 });
  const dates = page.getByRole("region", { name: "跨日任务时间线泳道" }).locator("[data-date]");
  await expect(heading).toHaveText("时间线 12月21–27日");
  await expect(page.getByLabel("时间线跨度")).toHaveCount(0);
  await expect(dates).toHaveCount(7);
  await expect(dates.first()).toHaveAttribute("data-date", "2026-12-21");
  await expect(dates.last()).toHaveAttribute("data-date", "2026-12-27");

  await page.getByRole("button", { name: "下一段" }).click();
  await expect(heading).toHaveText("时间线 12/28–1/3");
  await expect(dates.first()).toHaveAttribute("data-date", "2026-12-28");
  await expect(dates.last()).toHaveAttribute("data-date", "2027-01-03");
  await page.keyboard.press("ArrowLeft");
  await expect(heading).toHaveText("时间线 12月21–27日");

  await page.setViewportSize({ width: 375, height: 780 });
  await page.getByRole("button", { name: "下一段" }).click();
  await expect(heading).toHaveText("12/28–1/3");
  await expect(dates).toHaveCount(7);
  await page.getByRole("button", { name: "今天", exact: true }).click();
  await expect(heading).toHaveText("12月21–27日");
});
