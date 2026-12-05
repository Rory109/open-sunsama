import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { jwtAuth, type AuthVariables } from "../middleware/auth.js";

export const goalsRouter = new Hono<{ Variables: AuthVariables }>();

goalsRouter.use("*", jwtAuth);

const createGoalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(5000).nullable().optional(),
  targetDate: z.iso.date().nullable().optional(),
});

goalsRouter.post(
  "/",
  zValidator("json", createGoalSchema, (result) => {
    if (!result.success) throw result.error;
  })
);
