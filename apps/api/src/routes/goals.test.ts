import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { errorHandler } from "../middleware/error.js";
import { goalsRouter, milestonesRouter } from "./goals.js";
import { signToken } from "../lib/jwt.js";

const app = new Hono()
  .route("/goals", goalsRouter)
  .route("/milestones", milestonesRouter)
  .onError(errorHandler);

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

describe("milestone input", () => {
  it.each([
    [{ name: " " }, "name"],
    [{ dueDate: "2027-02-29" }, "dueDate"],
    [{ acceptanceCriteria: "x".repeat(5001) }, "acceptanceCriteria"],
  ])("rejects invalid milestone edits %j", async (input, field) => {
    const response = await app.request(
      "/milestones/40c80cba-c367-4fe8-8f22-c4e808576c2b",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${signToken("40c80cba-c367-4fe8-8f22-c4e808576c2b")}`,
        },
        body: JSON.stringify(input),
      }
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: {
        code: "VALIDATION_ERROR",
        errors: { [field]: expect.any(Array) },
      },
    });
  });
  it("requires a session to edit a milestone", async () => {
    const response = await app.request(
      "/milestones/40c80cba-c367-4fe8-8f22-c4e808576c2b",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "最终研究方案" }),
      }
    );
    expect(response.status).toBe(401);
  });
  it.each([
    [{ name: " " }, "name"],
    [{ name: "研究方案", dueDate: "2027-02-29" }, "dueDate"],
  ])("rejects invalid milestone input %j", async (input, field) => {
    const response = await app.request(
      "/goals/40c80cba-c367-4fe8-8f22-c4e808576c2b/milestones",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${signToken("40c80cba-c367-4fe8-8f22-c4e808576c2b")}`,
        },
        body: JSON.stringify(input),
      }
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: {
        code: "VALIDATION_ERROR",
        errors: { [field]: expect.any(Array) },
      },
    });
  });
});

describe("goal input", () => {
  it("returns a validation error for malformed JSON", async () => {
    const response = await app.request("/goals", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${signToken("40c80cba-c367-4fe8-8f22-c4e808576c2b")}`,
      },
      body: "{",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
  });
  it.each([
    [{}, "name"],
    [{ name: "   " }, "name"],
    [{ name: "x".repeat(121) }, "name"],
    [{ name: "论文与毕业", targetDate: "2027-02-30" }, "targetDate"],
    [{ name: "论文与毕业", targetDate: "2027-13-01" }, "targetDate"],
    [{ name: "论文与毕业", targetDate: "2027-1-01" }, "targetDate"],
    [{ name: "论文与毕业", targetDate: "0000-01-01" }, "targetDate"],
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

  it("validates edits before trying to access saved goals", async () => {
    const response = await app.request(
      "/goals/40c80cba-c367-4fe8-8f22-c4e808576c2b",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${signToken("40c80cba-c367-4fe8-8f22-c4e808576c2b")}`,
        },
        body: JSON.stringify({ name: "  " }),
      }
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR", errors: { name: expect.any(Array) } },
    });
  });
});
