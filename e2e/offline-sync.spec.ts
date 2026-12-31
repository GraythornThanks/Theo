import { expect, test } from "@playwright/test";

test("a browser stays locked during an outage and migrates legacy writes only after owner verification", async ({ page }) => {
  const user = { id: "cook", role: "owner", username: "test" };
  const session = { authenticated: true, role: "owner", user, authType: "session" };
  const writes: unknown[] = [];
  let available = false;
  await page.route("**/api/auth/session", route => available
    ? route.fulfill({ json: session })
    : route.fulfill({ status: 502, contentType: "text/html", body: "<h1>Bad Gateway</h1>" }));
  await page.route("**/api/space/snapshot**", route => route.fulfill({ json: {
    ...session, revision: 8, notes: [], recipes: [], plannerTasks: [],
  } }));
  await page.route("**/api/planner/tasks/existing", route => {
    writes.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });

  await page.goto("/tasks");
  await expect(page.getByText("服务器暂时不可用（502），请稍后重试")).toBeVisible();
  await page.evaluate(async user => {
    localStorage.setItem("theo.auth.token", "legacy-session");
    localStorage.setItem("theo.auth.user", JSON.stringify(user));
    localStorage.setItem("theo.auth.role", "owner");
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("keyval-store");
      open.onupgradeneeded = () => open.result.createObjectStore("keyval");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const transaction = open.result.transaction("keyval", "readwrite");
        const data = transaction.objectStore("keyval");
        data.put({ scope: JSON.stringify(["", user.id]), notes: [] }, "theo:snapshot:notes");
        data.put([{ key: "planner:task:existing", method: "PATCH", path: "/planner/tasks/existing",
          body: { title: "本机修改" }, textBase: { title: "旧标题" }, attempts: 1 }], "theo:sync:queue");
        transaction.oncomplete = () => { open.result.close(); resolve(); };
        transaction.onabort = () => reject(transaction.error);
      };
    });
  }, user);
  await page.goto("/tasks");
  await expect(page.getByRole("button", { name: "重新连接" })).toBeVisible();
  await expect(page.getByText("离线解锁")).toHaveCount(0);
  await expect(page.getByText("本机修改")).toHaveCount(0);
  await expect(page.getByLabel("主导航", { exact: true })).toHaveCount(0);
  expect(writes).toEqual([]);

  available = true;
  await page.getByRole("button", { name: "重新连接" }).click();
  await expect(page.getByLabel("主导航", { exact: true })).toBeVisible();
  await expect.poll(() => writes).toEqual([{ title: "本机修改", ifCurrent: { title: "旧标题" } }]);
  await page.reload();
  await expect(page.getByLabel("主导航", { exact: true })).toBeVisible();
  expect(writes).toHaveLength(1);
});
