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
  return (await response.json()).data as { token: string; user: { id: string } };
}

test("saves a goal and reads its details back through the API", async ({ request }) => {
  const session = await register(request);
  const headers = { Authorization: `Bearer ${session.token}` };
  const response = await request.post(`${API}/goals`, {
    headers,
    data: { name: "  论文与毕业  ", description: "完成研究并提交论文", targetDate: "2028-02-29" },
  });
  expect(response.status()).toBe(201);
  const goal = (await response.json()).data;
  expect(goal).toMatchObject({ name: "论文与毕业", description: "完成研究并提交论文", targetDate: "2028-02-29", userId: session.user.id });
  const listing = await request.get(`${API}/goals`, { headers });
  expect(listing.status()).toBe(200);
  expect((await listing.json()).data).toEqual([{ ...goal, milestones: [] }]);
});
