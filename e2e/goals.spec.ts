import { expect, test, type APIRequestContext } from "@playwright/test";

const API = `http://localhost:${process.env.API_PORT ?? 3201}`;

async function register(request: APIRequestContext) {
  const response = await request.post(`${API}/auth/register`, {
    data: {
      email: `goals-${crypto.randomUUID()}-e2e@example.com`,
      password: "E2e-Passw0rd",
      name: "Goal E2E",
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).data as {
    token: string;
    user: { id: string };
  };
}

test("keeps goals and milestones isolated between accounts", async ({
  request,
}) => {
  const owner = await register(request);
  const stranger = await register(request);
  const headers = { Authorization: `Bearer ${owner.token}` };
  const strangerHeaders = { Authorization: `Bearer ${stranger.token}` };
  const created = await request.post(`${API}/goals`, {
    headers,
    data: { name: "私人目标", userId: stranger.user.id },
  });
  expect(created.status()).toBe(201);
  const goal = (await created.json()).data;
  expect(goal.userId).toBe(owner.user.id);
  const child = await request.post(`${API}/goals/${goal.id}/milestones`, {
    headers,
    data: {
      name: "第一阶段",
      acceptanceCriteria: "交付可检查成果",
      dueDate: "2027-01-31",
    },
  });
  expect(child.status()).toBe(201);
  const milestone = (await child.json()).data;
  const listing = await request.get(`${API}/goals`, {
    headers: strangerHeaders,
  });
  expect((await listing.json()).data).toEqual([]);
  for (const path of [`/goals/${goal.id}`, `/milestones/${milestone.id}`]) {
    const response = await request.patch(`${API}${path}`, {
      headers: strangerHeaders,
      data: { name: "篡改" },
    });
    expect(response.status()).toBe(404);
  }
  const added = await request.post(`${API}/goals/${goal.id}/milestones`, {
    headers: strangerHeaders,
    data: { name: "越权添加" },
  });
  expect(added.status()).toBe(404);
  const missingId = crypto.randomUUID();
  for (const path of [`/goals/${missingId}`, `/milestones/${missingId}`]) {
    expect(
      (
        await request.patch(`${API}${path}`, {
          headers,
          data: { name: "不存在" },
        })
      ).status()
    ).toBe(404);
  }
  expect(
    (
      await request.post(`${API}/goals/${missingId}/milestones`, {
        headers,
        data: { name: "不存在" },
      })
    ).status()
  ).toBe(404);
  const update = await request.patch(`${API}/milestones/${milestone.id}`, {
    headers,
    data: {
      name: "第一阶段已修订",
      acceptanceCriteria: null,
      dueDate: null,
      goalId: missingId,
      userId: stranger.user.id,
    },
  });
  expect(update.status()).toBe(200);
  expect((await update.json()).data).toMatchObject({
    goalId: goal.id,
    userId: owner.user.id,
    acceptanceCriteria: null,
    dueDate: null,
  });
  const unchanged = await request.get(`${API}/goals`, { headers });
  expect((await unchanged.json()).data).toMatchObject([
    {
      name: "私人目标",
      milestones: [{ name: "第一阶段已修订", goalId: goal.id }],
    },
  ]);
});

test("saves a goal and reads its details back through the API", async ({
  request,
}) => {
  const session = await register(request);
  const headers = { Authorization: `Bearer ${session.token}` };
  const response = await request.post(`${API}/goals`, {
    headers,
    data: {
      name: "  论文与毕业  ",
      description: "完成研究并提交论文",
      targetDate: "2028-02-29",
    },
  });
  expect(response.status()).toBe(201);
  const goal = (await response.json()).data;
  expect(goal).toMatchObject({
    name: "论文与毕业",
    description: "完成研究并提交论文",
    targetDate: "2028-02-29",
    userId: session.user.id,
  });
  const listing = await request.get(`${API}/goals`, { headers });
  expect(listing.status()).toBe(200);
  expect((await listing.json()).data).toEqual([{ ...goal, milestones: [] }]);
  const edited = await request.patch(`${API}/goals/${goal.id}`, {
    headers,
    data: { name: "完成论文", description: null, targetDate: null },
  });
  expect(edited.status()).toBe(200);
  expect((await edited.json()).data).toMatchObject({
    id: goal.id,
    name: "完成论文",
    description: null,
    targetDate: null,
  });
  const reloaded = await request.get(`${API}/goals`, { headers });
  expect((await reloaded.json()).data).toMatchObject([
    { id: goal.id, name: "完成论文", description: null, targetDate: null },
  ]);
});

test("creates and edits a goal tree in the browser and restores it after reload", async ({
  page,
  request,
}) => {
  const session = await register(request);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((auth) => {
    localStorage.setItem("open_sunsama_token", auth.token);
    localStorage.setItem("open_sunsama_user", JSON.stringify(auth.user));
  }, session);
  await page.goto("/app/plan");
  await expect(
    page.getByRole("heading", { name: "计划", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "新建目标", exact: true }).click();
  await page.getByLabel("目标名称").fill("论文与毕业");
  await page.getByLabel("目标说明").fill("完成研究并提交论文");
  await page.getByLabel("目标日期").fill("2028-02-29");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  const tree = page.getByRole("navigation", { name: "目标树" });
  await expect(
    tree.getByRole("button", { name: "论文与毕业", exact: true })
  ).toBeVisible();
  await expect(tree.getByText("待拆解", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "新建里程碑", exact: true }).click();
  await page.getByLabel("里程碑名称").fill("研究方案");
  await page.getByLabel("验收说明").fill("完成导师确认的研究方案");
  await page.getByLabel("截止日期").fill("2027-06-30");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(
    tree.getByRole("button", { name: "研究方案", exact: true })
  ).toBeVisible();
  await page.getByLabel("里程碑名称").fill("最终研究方案");
  await page.getByLabel("验收说明").fill("研究方案通过导师评审");
  await page.getByLabel("截止日期").fill("2027-07-15");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(
    tree.getByRole("button", { name: "最终研究方案", exact: true })
  ).toBeVisible();
  await tree.getByRole("button", { name: "论文与毕业", exact: true }).click();
  await page.getByLabel("目标名称").fill("完成论文与答辩");
  await page.getByLabel("目标说明").fill("论文提交并通过答辩");
  await page.getByLabel("目标日期").fill("2028-03-15");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(
    tree.getByRole("button", { name: "完成论文与答辩", exact: true })
  ).toBeVisible();
  await tree.getByRole("button", { name: "收起 完成论文与答辩" }).click();
  await expect(
    tree.getByRole("button", { name: "最终研究方案", exact: true })
  ).toBeHidden();
  await tree.getByRole("button", { name: "展开 完成论文与答辩" }).click();
  await expect(
    tree.getByRole("button", { name: "最终研究方案", exact: true })
  ).toBeVisible();
  await page.reload();
  await tree
    .getByRole("button", { name: "完成论文与答辩", exact: true })
    .click();
  await expect(page.getByLabel("目标说明")).toHaveValue("论文提交并通过答辩");
  await expect(page.getByLabel("目标日期")).toHaveValue("2028-03-15");
  await tree.getByRole("button", { name: "展开 完成论文与答辩" }).click();
  await tree.getByRole("button", { name: "最终研究方案", exact: true }).click();
  await expect(page.getByLabel("验收说明")).toHaveValue("研究方案通过导师评审");
  await expect(page.getByLabel("截止日期")).toHaveValue("2027-07-15");
  const listing = await request.get(`${API}/goals`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  const [goal] = (await listing.json()).data;
  expect(goal).toMatchObject({
    name: "完成论文与答辩",
    description: "论文提交并通过答辩",
    targetDate: "2028-03-15",
    milestones: [
      {
        name: "最终研究方案",
        acceptanceCriteria: "研究方案通过导师评审",
        dueDate: "2027-07-15",
        goalId: goal.id,
      },
    ],
  });
  expect(errors).toEqual([]);
});

test("retains a draft on save failure and lets the user retry", async ({
  page,
  request,
}) => {
  const session = await register(request);
  await page.addInitScript((auth) => {
    localStorage.setItem("open_sunsama_token", auth.token);
    localStorage.setItem("open_sunsama_user", JSON.stringify(auth.user));
  }, session);
  await page.goto("/app/plan");
  await page.getByRole("button", { name: "新建目标", exact: true }).click();
  await page.getByLabel("目标名称").fill("保留未保存内容");
  await page.getByLabel("目标说明").fill("网络恢复后继续保存");
  await page.getByLabel("目标日期").fill("2027-09-01");
  await page.route(`${API}/goals`, (route) =>
    route.request().method() === "POST"
      ? route.abort("failed")
      : route.continue()
  );
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "保存失败" })
  ).toBeVisible();
  await expect(page.getByLabel("目标名称")).toHaveValue("保留未保存内容");
  await expect(page.getByLabel("目标说明")).toHaveValue("网络恢复后继续保存");
  await expect(page.getByLabel("目标日期")).toHaveValue("2027-09-01");
  await page.unroute(`${API}/goals`);
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(
    page
      .getByRole("navigation", { name: "目标树" })
      .getByRole("button", { name: "保留未保存内容", exact: true })
  ).toBeVisible();
  const listing = await request.get(`${API}/goals`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  expect((await listing.json()).data).toMatchObject([
    {
      name: "保留未保存内容",
      description: "网络恢复后继续保存",
      targetDate: "2027-09-01",
    },
  ]);
});

test.describe("mobile plan in another timezone", () => {
  test.use({ timezoneId: "America/Los_Angeles" });
  test("opens the plan from mobile navigation and keeps calendar dates across timezones", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const session = await register(request);
    const created = await request.post(`${API}/goals`, {
      headers: { Authorization: `Bearer ${session.token}` },
      data: {
        name: "一个包含较长名称并需要在手机屏幕上自然换行的长期研究目标",
        targetDate: "2028-02-29",
      },
    });
    expect(created.status()).toBe(201);
    const goal = (await created.json()).data;
    await page.addInitScript((auth) => {
      localStorage.setItem("open_sunsama_token", auth.token);
      localStorage.setItem("open_sunsama_user", JSON.stringify(auth.user));
    }, session);
    await page.goto("/app/more");
    await page.getByRole("link", { name: "计划", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/plan$/);
    await page
      .getByRole("navigation", { name: "目标树" })
      .getByRole("button", { name: goal.name, exact: true })
      .click();
    await expect(page.getByLabel("目标日期")).toHaveValue("2028-02-29");
    await expect(
      page.getByRole("button", { name: "新建里程碑", exact: true })
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
  });
});
