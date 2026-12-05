import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { errorHandler } from "../middleware/error.js";
import { goalsRouter } from "./goals.js";
import { signToken } from "../lib/jwt.js";

const app = new Hono().route("/goals", goalsRouter).onError(errorHandler);

describe("goal access", () => {
  it("requires a signed-in session before creating a goal", async () => {
    const response = await app.request("/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "论文与毕业" }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      success: false,
      error: { code: "AUTHENTICATION_ERROR", statusCode: 401 },
    });
  });
});

describe("goal input", () => {
  it.each([
    [{}, "name"],
    [{ name: "   " }, "name"],
    [{ name: "x".repeat(121) }, "name"],
    [{ name: "论文与毕业", targetDate: "2027-02-30" }, "targetDate"],
    [{ name: "论文与毕业", targetDate: "2027-13-01" }, "targetDate"],
    [{ name: "论文与毕业", targetDate: "2027-1-01" }, "targetDate"],
  ])("rejects invalid input %j", async (input, field) => {
    const response = await app.request("/goals", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${signToken("40c80cba-c367-4fe8-8f22-c4e808576c2b")}`,
      },
      body: JSON.stringify(input),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        errors: { [field]: expect.any(Array) },
      },
    });
  });
});
