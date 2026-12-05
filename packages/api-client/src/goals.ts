import type {
  Goal,
  Milestone,
  GoalWithMilestones,
  CreateGoalInput,
  UpdateGoalInput,
  CreateMilestoneInput,
  UpdateMilestoneInput,
} from "@open-sunsama/types";
import type { OpenSunsamaClient, RequestOptions } from "./client.js";

interface Response<T> {
  success: boolean;
  data: T;
}

export function createGoalsApi(client: OpenSunsamaClient) {
  return {
    async list(options?: RequestOptions): Promise<GoalWithMilestones[]> {
      return (
        await client.get<Response<GoalWithMilestones[]>>("goals", options)
      ).data;
    },
    async create(
      input: CreateGoalInput,
      options?: RequestOptions
    ): Promise<Goal> {
      return (await client.post<Response<Goal>>("goals", input, options)).data;
    },
    async update(
      id: string,
      input: UpdateGoalInput,
      options?: RequestOptions
    ): Promise<Goal> {
      return (await client.patch<Response<Goal>>(`goals/${id}`, input, options))
        .data;
    },
    async createMilestone(
      goalId: string,
      input: CreateMilestoneInput,
      options?: RequestOptions
    ): Promise<Milestone> {
      return (
        await client.post<Response<Milestone>>(
          `goals/${goalId}/milestones`,
          input,
          options
        )
      ).data;
    },
    async updateMilestone(
      id: string,
      input: UpdateMilestoneInput,
      options?: RequestOptions
    ): Promise<Milestone> {
      return (
        await client.patch<Response<Milestone>>(
          `milestones/${id}`,
          input,
          options
        )
      ).data;
    },
  };
}

export type GoalsApi = ReturnType<typeof createGoalsApi>;
