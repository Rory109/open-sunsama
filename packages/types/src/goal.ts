/** Calendar dates stay as YYYY-MM-DD strings, independent of the viewer's timezone. */
export interface Goal {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Milestone {
  id: string;
  goalId: string;
  userId: string;
  name: string;
  acceptanceCriteria: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GoalWithMilestones extends Goal {
  milestones: Milestone[];
}

export interface CreateGoalInput {
  name: string;
  description?: string | null;
  targetDate?: string | null;
}

export type UpdateGoalInput = Partial<CreateGoalInput>;

export interface CreateMilestoneInput {
  name: string;
  acceptanceCriteria?: string | null;
  dueDate?: string | null;
}

export type UpdateMilestoneInput = Partial<CreateMilestoneInput>;
