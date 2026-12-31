import { expect, test } from "@playwright/test";
import type { Task } from "../src/types/planner";

test.use({ timezoneId: "Asia/Singapore" });

test.beforeEach(async ({ page }) => {
  const session = { authenticated: true, role: "owner", user: { id: "test", role: "owner" } };
  const todo: Task = {
    id: "today", kind: "todo", title: "领取游戏", list: "inbox", date: "2026-12-21",
    created: "2026-12-20", order: 1, section: null, endDate: null, time: null,
    done: false, doneAt: null, pri: 0, tags: [], items: [], notes: "", dur: 60,
  };
  const plannerTasks = [
    todo,
    { ...todo, id: "late", date: "2026-12-20", title: "昨日待办" },
    { ...todo, id: "later", date: "2026-12-22" },
    { ...todo, id: "event", kind: "event", title: "演出开始", time: "19:00" },
  ];
  await page.clock.setFixedTime(new Date("2026-12-21T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("theo.auth.token", "local-test"));
  await page.route("**/api/auth/session", route => route.fulfill({ json: session }));
  await page.route("**/api/space/snapshot", route => route.fulfill({ json: { ...session, plannerTasks } }));
  await page.route("**/api/planner/tasks/*", route => route.fulfill({ json: { ok: true } }));
});

test("an anniversary keeps one original date through navigation, editing, deletion and undo", async ({ page }) => {
  await page.goto("/calendar?view=month");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "生日与纪念日", exact: true }).click();
  await dialog.getByRole("button", { name: "新建纪念日" }).click();
  await dialog.getByLabel("纪念日名称").fill("相识");
  await dialog.getByLabel("起始日期").fill("2020-12-21");
  await expect(dialog).toContainText("6 周年");
  const write = page.waitForRequest(req => req.method() === "PUT" && req.url().includes("/planner/tasks/"));
  await dialog.getByRole("button", { name: "添加纪念日" }).click();
  const saved = (await write).postDataJSON();
  expect(saved).toMatchObject({ title: "相识", kind: "event", date: "2020-12-21", time: null, anniversary: "solar" });
  await dialog.getByRole("button", { name: "在日历查看相识" }).click();
  const day = page.getByRole("region", { name: "12月21日的日程" });
  const item = day.getByText("相识 · 6 周年");
  await expect(item).toBeVisible();
  await expect(day.getByRole("checkbox")).toHaveCount(1);
  await page.getByRole("button", { name: "时间线", exact: true }).click();
  const bar = page.locator("[data-tl-bar]").filter({ hasText: "相识" });
  await expect(bar).toContainText("6 周年");
  await expect(bar.locator("[data-tl-resize]")).toHaveCount(0);
  await bar.click();
  await expect(dialog.getByLabel("起始日期")).toHaveValue("2020-12-21");
  await dialog.getByLabel("纪念日名称").fill("初见");
  const patch = page.waitForRequest(req => req.method() === "PATCH" && req.url().endsWith(saved.id));
  await dialog.getByRole("button", { name: "保存" }).click();
  expect((await patch).postDataJSON()).toEqual({ title: "初见", ifCurrent: { title: "相识" } });
  await page.getByRole("button", { name: "月", exact: true }).click();
  await day.getByText("初见 · 6 周年").click();
  await dialog.getByRole("button", { name: "删除纪念日" }).click();
  await expect(day.getByText(/初见/)).toHaveCount(0);
  await page.getByRole("status").filter({ hasText: "删除" }).getByRole("button", { name: "撤销" }).click();
  await expect(day.getByText("初见 · 6 周年")).toBeVisible();
});

test("a lunar anniversary can be created from a mobile date and opens its next occurrence", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 735 });
  await page.goto("/calendar?view=month");
  await page.getByRole("button", { name: "为12月21日添加事项" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("要做什么").fill("生日");
  await dialog.getByLabel("时间（选填）").fill("10:30");
  await dialog.getByLabel("备注（选填）").fill("订蛋糕");
  await dialog.getByRole("button", { name: "纪念日" }).click();
  await expect(dialog.getByLabel("纪念日名称")).toHaveValue("生日");
  await expect(dialog.getByLabel("当天提醒")).toHaveValue("10:30");
  await expect(dialog.getByLabel("备注（选填）")).toHaveValue("订蛋糕");
  await dialog.getByLabel("起始日期").fill("2025-01-29");
  await dialog.getByRole("button", { name: "每年农历" }).click();
  await expect(dialog).toContainText("每年农历正月初一");
  await expect(dialog).toContainText("2027-02-06");
  await dialog.getByRole("button", { name: "添加纪念日" }).click();
  await page.getByRole("button", { name: "生日与纪念日", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "在日历查看生日" })).toContainText("农历正月初一");
  await dialog.getByRole("button", { name: "在日历查看生日" }).click();
  await expect(page.getByRole("region", { name: "2月6日的日程" })).toContainText("生日 · 2 周年");
});

test("birthdays show the age on the selected day, keep reminder choices and can be reclassified", async ({ page }) => {
  await page.goto("/calendar?view=month");
  const dialog = page.getByRole("dialog");
  const click = (name: string) => dialog.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "生日与纪念日" }).click();
  await click("新建生日");
  await dialog.getByLabel("姓名或称呼").fill("小林");
  await dialog.getByLabel("出生日期").fill("2000-12-21");
  await expect(dialog).toContainText("满 26 岁");
  await click("提前 7 天");
  await expect(dialog.getByLabel("提醒时间")).toHaveValue("09:00");
  await click("当天");
  await click("提前 1 天");
  await dialog.getByLabel("提醒时间").fill("08:30");
  const put = page.waitForRequest(req => req.method() === "PUT" && req.url().includes("/planner/tasks/"));
  await click("添加生日");
  const saved = (await put).postDataJSON();
  expect(saved).toMatchObject({ title: "小林", date: "2000-12-21", time: "08:30", kind: "event",
    anniversary: "solar", anniversaryKind: "birthday", reminderDays: [0, 1, 7] });
  await click("纪念日");
  await expect(dialog.getByText("小林")).toHaveCount(0);
  await click("生日");
  await expect(dialog.getByText("小林")).toBeVisible();
  await click("在日历查看小林");
  const today = page.getByRole("region", { name: "12月21日的日程" });
  await expect(today.getByRole("img", { name: "生日" })).toBeVisible();
  await today.getByText("小林 · 26 岁").click();
  await expect(dialog.getByLabel("出生日期")).toHaveValue("2000-12-21");
  await expect(dialog.getByLabel("提醒时间")).toHaveValue("08:30");
  await click("纪念日");
  await click("当天");
  await expect(dialog).toContainText("26 周年");
  const patch = page.waitForRequest(req => req.method() === "PATCH" && req.url().endsWith(saved.id));
  await click("保存");
  expect((await patch).postDataJSON()).toEqual({
    anniversaryKind: "anniversary", reminderDays: [1, 7],
    ifCurrent: { anniversaryKind: "birthday", reminderDays: [0, 1, 7] },
  });
  await expect(today.getByText("小林 · 26 周年")).toBeVisible();
  await page.getByRole("status").filter({ hasText: "已更新" }).getByRole("button", { name: "撤销" }).click();
  await expect(today.getByText("小林 · 26 岁")).toBeVisible();
});

test.describe("mobile birthday entry", () => {
  test.use({ viewport: { width: 320, height: 735 }, colorScheme: "dark", hasTouch: true, isMobile: true });

  test("chooses a lunar leap month directly and preserves it across calendar changes", async ({ page }) => {
    await page.goto("/calendar?view=month");
    const dialog = page.getByRole("dialog");
    const tap = (name: string) => dialog.getByRole("button", { name, exact: true }).tap();
    await page.getByRole("button", { name: "生日与纪念日" }).tap();
    await tap("新建生日");
    await dialog.getByLabel("姓名或称呼").fill("妹妹");
    await tap("每年农历");
    await dialog.getByLabel("农历年份").selectOption({ label: "2025年" });
    await dialog.getByLabel("农历月份").selectOption({ label: "闰六月" });
    await expect(dialog.getByLabel("农历日期").locator("option")).toHaveCount(29);
    await dialog.getByLabel("农历日期").selectOption({ label: "初一" });
    await expect(dialog).toContainText("2027-07-04 · 满 2 岁");
    await expect(dialog).toContainText("每年农历闰六月初一");
    await tap("每年公历");
    await expect(dialog.getByLabel("出生日期")).toHaveValue("2025-07-25");
    await tap("每年农历");
    await tap("提前 1 天");
    await expect(dialog.getByRole("button", { name: "当天", exact: true })).toHaveAttribute("aria-pressed", "false");
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const put = page.waitForRequest(req => req.method() === "PUT" && req.url().includes("/planner/tasks/"));
    await tap("添加生日");
    expect((await put).postDataJSON()).toMatchObject({ anniversaryKind: "birthday", anniversary: "lunar",
      date: "2025-07-25", time: "09:00", reminderDays: [1] });
    await tap("编辑生日：妹妹");
    await expect(dialog.getByLabel("农历月份").locator("option:checked")).toHaveText("闰六月");
    await tap("提前 1 天");
    const patch = page.waitForRequest(req => req.method() === "PATCH" && req.url().includes("/planner/tasks/"));
    await tap("保存");
    expect((await patch).postDataJSON()).toEqual({
      time: null, reminderDays: [], ifCurrent: { time: "09:00", reminderDays: [1] },
    });
    const undo = page.waitForRequest(req => req.method() === "PATCH" && req.url().includes("/planner/tasks/"));
    await tap("撤销");
    expect((await undo).postDataJSON()).toEqual({
      time: "09:00", reminderDays: [1], ifCurrent: { time: null, reminderDays: [] },
    });
    await tap("在日历查看妹妹");
    await expect(page.getByRole("region", { name: "7月4日的日程" })).toContainText("妹妹 · 2 岁");
  });
});


test("calendar shows a lunar date without adding an agenda item or changing the selected civil date", async ({ page }) => {
  await page.goto("/calendar?view=month");
  const winter = page.locator('[data-calendar-day="2026-12-22"]');
  await expect(winter).toHaveAccessibleDescription("农历丙午马年冬月十四 · 冬至");
  await winter.click();
  const agenda = page.getByRole("region", { name: "12月22日的日程" });
  await expect(agenda).toContainText("农历丙午马年冬月十四 · 冬至");
  await expect(agenda.getByRole("listitem")).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(winter).toContainText("冬至");
  await page.getByRole("button", { name: "下一段" }).click();
  await page.getByRole("button", { name: "下一段" }).click();
  const spring = page.locator('[data-calendar-day="2027-02-06"]');
  await expect(spring).toContainText("春节");
  await spring.click();
  const selected = page.getByRole("region", { name: "2月6日的日程" });
  await expect(selected).toContainText("农历丁未羊年正月初一 · 春节");
  await expect(selected).toContainText("这一天还没有日程");
  await selected.getByRole("button", { name: "为2月6日添加事项" }).click();
  await expect(page.getByLabel("开始日期")).toHaveValue("2027-02-06");
});

test("an ignored carryover has a distinct strike on its original calendar day", async ({ page }) => {
  await page.goto("/tasks?view=today");
  await page.getByRole("button", { name: "忽略顺延：昨日待办，昨天" }).click();
  await page.keyboard.press("2");
  await page.locator('[data-calendar-day="2026-12-20"]').click();

  const chip = page.getByRole("button", { name: "昨日待办", exact: true });
  const day = page.getByRole("region", { name: "12月20日的日程" });
  const title = day.getByText("昨日待办", { exact: true });
  const check = day.getByRole("checkbox");
  await expect(check).not.toBeChecked();
  await expect(chip).toHaveAccessibleDescription(/已忽略顺延/);
  await expect(chip).toHaveCSS("text-decoration-line", "line-through");
  await expect(chip).toHaveCSS("text-decoration-style", "dashed");
  const ignoredColor = await chip.evaluate(el => getComputedStyle(el).textDecorationColor);
  await expect(title).toHaveCSS("text-decoration-line", "line-through");
  await expect(title).toHaveCSS("text-decoration-color", ignoredColor);

  await title.click();
  await page.getByRole("button", { name: "恢复顺延" }).click();
  await expect(chip).toHaveCSS("text-decoration-line", "none");
  await expect(chip).not.toHaveAccessibleDescription(/已忽略顺延/);
  await expect(title).toHaveCSS("text-decoration-line", "none");
  await page.getByRole("button", { name: "关闭详情" }).click();
  await check.click();
  await expect(chip).toHaveCSS("text-decoration-line", "line-through");
  await expect(chip).toHaveCSS("text-decoration-style", "solid");
  await expect(chip).not.toHaveCSS("text-decoration-color", ignoredColor);
});

test("calendar and details ignore and restore a single scheduled todo", async ({ page }) => {
  await page.goto("/calendar?view=month");
  const day = page.getByRole("region", { name: "12月21日的日程" });
  const title = day.getByText("领取游戏");
  const ignore = day.getByRole("button", { name: "忽略：领取游戏，12月21日" });
  const restore = day.getByRole("button", { name: "恢复：领取游戏，12月21日" });
  await expect(day.getByRole("button", { name: /忽略：演出开始/ })).toHaveCount(0);
  const write = page.waitForRequest(req => req.method() === "PATCH" && req.url().endsWith("/tasks/today"));
  await ignore.click();
  expect((await write).postDataJSON()).toMatchObject({
    carryoverIgnored: true, ifCurrent: { date: "2026-12-21", done: false, carryoverIgnored: false },
  });
  await expect(page.getByRole("textbox", { name: "任务标题" })).toHaveCount(0);
  await expect(title).toHaveCSS("text-decoration-style", "dashed");
  await expect(day.getByRole("checkbox")).not.toBeChecked();
  await restore.click();
  await expect(title).toHaveCSS("text-decoration-line", "none");
  await title.click();
  await page.getByRole("button", { name: "忽略", exact: true }).click();
  await expect(restore).toBeVisible();
  await page.getByRole("button", { name: "恢复", exact: true }).click();
  await expect(ignore).toBeVisible();
  await page.getByRole("button", { name: "关闭详情" }).click();

  await page.setViewportSize({ width: 320, height: 700 });
  await day.getByRole("button", { name: /查看本月日程/ }).click();
  const month = page.getByRole("region", { name: "本月日程" });
  await month.getByRole("button", { name: "忽略：领取游戏，12月22日" }).click();
  await expect(month.getByRole("button", { name: "恢复：领取游戏，12月22日" })).toBeVisible();
  await expect(month.getByRole("button", { name: "忽略：领取游戏，12月21日" })).toBeVisible();
});

test("calendar checkboxes toggle only the selected todo without opening details", async ({ page }) => {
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

test("the entry dialog keeps its size and date range when switching between todos and events", async ({ page }) => {
  await page.goto("/calendar?view=month");
  await page.getByRole("button", { name: "为12月21日添加事项" }).click();
  const dialog = page.getByRole("dialog", { name: "添加事项" });
  const start = dialog.getByLabel("开始日期");
  const end = dialog.getByLabel("结束日期（选填）");
  await expect(start).toHaveValue("2026-12-21");
  await expect(end).toHaveValue("");
  await dialog.getByLabel("要做什么").fill("跨年旅行");
  await end.fill("2026-12-23");
  await start.fill("2026-12-31");
  await expect(dialog.getByText("结束日期不能早于开始日期。")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "添加待办" })).toBeDisabled();
  await end.fill("2027-01-02");

  const toggle = async (name: string) => {
    const before = await dialog.boundingBox();
    await dialog.getByRole("button", { name, exact: true }).click();
    expect(await dialog.boundingBox()).toEqual(before);
    await expect(end).toHaveValue("2027-01-02");
  };
  await toggle("事件");
  await expect(dialog).not.toContainText("网页版仅在页面打开时显示提醒");
  await page.setViewportSize({ width: 320, height: 640 });
  await toggle("待办");
  await toggle("事件");
  await dialog.getByLabel("提醒时间").fill("10:15");
  const write = page.waitForRequest(req => req.method() === "PUT" && req.url().includes("/planner/tasks/"));
  await dialog.getByRole("button", { name: "添加事件" }).click();
  expect((await write).postDataJSON()).toMatchObject({
    kind: "event", title: "跨年旅行", date: "2026-12-31", endDate: "2027-01-02", time: "10:15",
  });
});

test("a quick entry retains its duration until the end date is edited or cleared", async ({ page }) => {
  await page.goto("/tasks?view=today");
  await page.getByLabel("快速添加任务").fill("明天 出差 持续3天");
  await page.getByRole("button", { name: "添加事件" }).click();
  const dialog = page.getByRole("dialog", { name: "添加事项" });
  const end = dialog.getByLabel("结束日期（选填）");
  await expect(end).toHaveValue("2026-12-24");
  await dialog.getByLabel("开始日期").fill("2026-12-31");
  await expect(end).toHaveValue("2027-01-02");
  await end.clear();
  await dialog.getByRole("button", { name: "待办", exact: true }).click();
  const write = page.waitForRequest(req => req.method() === "PUT" && req.url().includes("/planner/tasks/"));
  await dialog.getByRole("button", { name: "添加待办" }).click();
  expect((await write).postDataJSON()).toMatchObject({
    kind: "todo", title: "出差", date: "2026-12-31", endDate: null,
  });
});
