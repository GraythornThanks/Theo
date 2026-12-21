import { expect, test } from "@playwright/test";
import type { Task } from "../src/types/planner";

test.use({ timezoneId: "Asia/Singapore" });

test("calendar checkboxes toggle only the selected todo without opening details", async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const todo: Task = {
    id: "today", kind: "todo", title: "领取游戏", list: "inbox", date: "2026-12-21",
    created: "2026-12-20", order: 1, section: null, endDate: null, time: null,
    done: false, doneAt: null, pri: 0, tags: [], items: [], notes: "", dur: 60,
  };
  const plannerTasks = [
    todo,
    { ...todo, id: "later", date: "2026-12-22" },
    { ...todo, id: "event", kind: "event", title: "演出开始", time: "19:00" },
  ];
  await page.clock.setFixedTime(new Date("2026-12-21T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({ json: { ...session, plannerTasks } }));
  await page.route("**/api/planner/tasks/*", route => route.fulfill({ json: { ok: true } }));
  await page.goto("/calendar?view=month");

  const day = page.getByRole("region", { name: "12月21日的日程" });
  const check = day.getByRole("checkbox");
  const chip = page.getByRole("button", { name: "领取游戏", exact: true }).first();
  await expect(day.getByText("演出开始")).toBeVisible();
  await expect(check).toHaveCount(1);
  const write = page.waitForRequest(req => req.method() === "PATCH" && req.url().endsWith("/tasks/today"));
  await check.click();
  expect((await write).postDataJSON()).toMatchObject({ done: true, doneAt: "2026-12-21" });
  await expect(check).toBeChecked();
  await expect(chip).toHaveClass(/line-through/);
  await expect(page.getByRole("textbox", { name: "任务标题" })).toHaveCount(0);
  await page.getByRole("button", { name: "撤销" }).click();
  await expect(check).not.toBeChecked();
  await expect(chip).not.toHaveClass(/line-through/);

  await day.getByRole("button", { name: /查看本月日程/ }).click();
  const month = page.getByRole("region", { name: "本月日程" });
  const first = month.getByRole("checkbox", { name: /领取游戏，12月21日/ });
  await first.press("Space");
  await expect(first).toBeChecked();
  await expect(month.getByRole("checkbox", { name: /领取游戏，12月22日/ })).not.toBeChecked();
  await month.getByRole("button", { name: "返回12月21日" }).click();
  await expect(check).toBeChecked();
  await check.click();
  await expect(check).not.toBeChecked();
  await day.getByText("领取游戏").click();
  await expect(page.getByRole("textbox", { name: "任务标题" })).toHaveValue("领取游戏");
});
