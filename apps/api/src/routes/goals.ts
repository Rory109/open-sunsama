import { Hono, type ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { getDb, goals, milestones, eq, and, asc } from "@open-sunsama/database";
import { NotFoundError, ValidationError } from "@open-sunsama/utils";
import { jwtAuth, type AuthVariables } from "../middleware/auth.js";
import { errorHandler } from "../middleware/error.js";

export const goalsRouter = new Hono<{ Variables: AuthVariables }>();
export const milestonesRouter = new Hono<{ Variables: AuthVariables }>();

const goalErrorHandler: ErrorHandler = (error, c) =>
  errorHandler(
    error instanceof HTTPException && error.status === 400
      ? new ValidationError(error.message)
      : error,
    c
  );
goalsRouter.onError(goalErrorHandler);
milestonesRouter.onError(goalErrorHandler);

goalsRouter.use("*", jwtAuth);
milestonesRouter.use("*", jwtAuth);

goalsRouter.get("/", async (c) => {
  const data = await getDb()
    .select()
    .from(goals)
    .where(eq(goals.userId, c.get("userId")))
    .orderBy(asc(goals.createdAt), asc(goals.id));
  const children = await getDb()
    .select()
    .from(milestones)
    .where(eq(milestones.userId, c.get("userId")))
    .orderBy(asc(milestones.createdAt), asc(milestones.id));
  const byGoal = new Map<string, typeof children>();
  for (const child of children) {
    const group = byGoal.get(child.goalId) ?? [];
    group.push(child);
    byGoal.set(child.goalId, group);
  }
  return c.json({
    success: true,
    data: data.map((goal) => ({
      ...goal,
      milestones: byGoal.get(goal.id) ?? [],
    })),
  });
});

// PostgreSQL has no year zero; retain ISO calendar dates in the range used by the UI.
const calendarDate = z.iso
  .date()
  .refine((value) => value >= "0001-01-01", "Invalid calendar date");

const createGoalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(5000).nullable().optional(),
  targetDate: calendarDate.nullable().optional(),
});

goalsRouter.post(
  "/",
  zValidator("json", createGoalSchema, (result) => {
    if (!result.success) throw result.error;
  }),
  async (c) => {
    const [data] = await getDb()
      .insert(goals)
      .values({
        ...c.req.valid("json"),
        userId: c.get("userId"),
      })
      .returning();
    return c.json({ success: true, data }, 201);
  }
);

const createMilestoneSchema = z.object({
  name: z.string().trim().min(1).max(120),
  acceptanceCriteria: z.string().max(5000).nullable().optional(),
  dueDate: calendarDate.nullable().optional(),
});

milestonesRouter.patch(
  "/:id",
  zValidator("param", z.object({ id: z.uuid() }), (result) => {
    if (!result.success) throw result.error;
  }),
  zValidator("json", createMilestoneSchema.partial(), (result) => {
    if (!result.success) throw result.error;
  }),
  async (c) => {
    const { id } = c.req.valid("param");
    const [data] = await getDb()
      .update(milestones)
      .set({ ...c.req.valid("json"), updatedAt: new Date() })
      .where(and(eq(milestones.id, id), eq(milestones.userId, c.get("userId"))))
      .returning();
    if (!data) throw new NotFoundError("Milestone", id);
    return c.json({ success: true, data });
  }
);

goalsRouter.post(
  "/:id/milestones",
  zValidator("param", z.object({ id: z.uuid() }), (result) => {
    if (!result.success) throw result.error;
  }),
  zValidator("json", createMilestoneSchema, (result) => {
    if (!result.success) throw result.error;
  }),
  async (c) => {
    const { id } = c.req.valid("param");
    const userId = c.get("userId");
    const db = getDb();
    const [goal] = await db
      .select({ id: goals.id })
      .from(goals)
      .where(and(eq(goals.id, id), eq(goals.userId, userId)))
      .limit(1);
    if (!goal) throw new NotFoundError("Goal", id);
    const [data] = await db
      .insert(milestones)
      .values({
        ...c.req.valid("json"),
        goalId: id,
        userId,
      })
      .returning();
    return c.json({ success: true, data }, 201);
  }
);

goalsRouter.patch(
  "/:id",
  zValidator("param", z.object({ id: z.uuid() }), (result) => {
    if (!result.success) throw result.error;
  }),
  zValidator("json", createGoalSchema.partial(), (result) => {
    if (!result.success) throw result.error;
  }),
  async (c) => {
    const { id } = c.req.valid("param");
    const [data] = await getDb()
      .update(goals)
      .set({ ...c.req.valid("json"), updatedAt: new Date() })
      .where(and(eq(goals.id, id), eq(goals.userId, c.get("userId"))))
      .returning();
    if (!data) throw new NotFoundError("Goal", id);
    return c.json({ success: true, data });
  }
);
