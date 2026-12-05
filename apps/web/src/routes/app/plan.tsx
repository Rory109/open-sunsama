import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Flag, Plus, Target } from "lucide-react";
import type { GoalWithMilestones, Milestone } from "@open-sunsama/types";
import { Button, Input, Label, Textarea } from "@/components/ui";
import { getApi } from "@/lib/api";
import { goalKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";

type Selection =
  | { kind: "new-goal" }
  | { kind: "goal"; id: string }
  | { kind: "new-milestone"; goalId: string }
  | { kind: "milestone"; id: string; goalId: string };

type Draft = { name: string; details: string; date: string };

export default function PlanPage() {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const goals = useQuery({
    queryKey: goalKeys.all,
    queryFn: () => getApi().goals.list(),
    enabled: isAuthenticated,
  });
  const [selection, setSelection] = useState<Selection | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const save = useMutation({
    mutationFn: async (draft: Draft): Promise<Selection> => {
      const api = getApi().goals;
      if (!selection) throw new Error("请先选择目标或里程碑");
      if (selection.kind === "goal" || selection.kind === "new-goal") {
        const input = {
          name: draft.name.trim(),
          description: draft.details || null,
          targetDate: draft.date || null,
        };
        const saved =
          selection.kind === "new-goal"
            ? await api.create(input)
            : await api.update(selection.id, input);
        return { kind: "goal", id: saved.id };
      }
      const input = {
        name: draft.name.trim(),
        acceptanceCriteria: draft.details || null,
        dueDate: draft.date || null,
      };
      const saved =
        selection.kind === "new-milestone"
          ? await api.createMilestone(selection.goalId, input)
          : await api.updateMilestone(selection.id, input);
      return { kind: "milestone", id: saved.id, goalId: saved.goalId };
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: goalKeys.all });
      if (saved.kind === "milestone") {
        setExpanded((old) => new Set([...old, saved.goalId]));
      }
      setSelection(saved);
    },
  });

  function select(next: Selection) {
    save.reset();
    setSelection(next);
  }

  const selectedGoal =
    selection && selection.kind !== "new-goal"
      ? goals.data?.find(
          (goal) =>
            goal.id ===
            (selection.kind === "goal" ? selection.id : selection.goalId)
        )
      : undefined;
  const selectedMilestone =
    selection?.kind === "milestone"
      ? selectedGoal?.milestones.find(
          (milestone) => milestone.id === selection.id
        )
      : undefined;
  const isGoal = selection?.kind === "goal" || selection?.kind === "new-goal";
  const selectedNode = isGoal ? selectedGoal : selectedMilestone;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-12 items-center justify-between gap-3 px-4">
        <h1 className="text-lg font-semibold">计划</h1>
        <Button
          size="sm"
          onClick={() => select({ kind: "new-goal" })}
          disabled={save.isPending}
        >
          <Plus aria-hidden="true" />
          新建目标
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto lg:flex lg:overflow-hidden">
        <nav
          aria-label="目标树"
          className="max-h-[40vh] overflow-y-auto bg-muted/30 p-3 lg:max-h-none lg:w-80 lg:shrink-0"
        >
          {goals.isPending && (
            <p role="status" className="p-2 text-sm text-muted-foreground">
              正在加载目标…
            </p>
          )}
          {goals.isError && (
            <div role="alert" className="space-y-2 p-2 text-sm">
              <p>加载失败，请重试。</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void goals.refetch()}
              >
                重新加载
              </Button>
            </div>
          )}
          {goals.data?.length === 0 && (
            <p className="p-2 text-sm text-muted-foreground">
              还没有目标，创建一个目标开始规划。
            </p>
          )}
          <ul className="space-y-1">
            {goals.data?.map((goal) => {
              const open = expanded.has(goal.id);
              return (
                <li key={goal.id}>
                  <div className="flex min-w-0 items-start gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="shrink-0 max-lg:min-h-11 max-lg:min-w-11"
                      aria-label={`${open ? "收起" : "展开"} ${goal.name}`}
                      aria-expanded={open}
                      aria-controls={`goal-${goal.id}`}
                      onClick={() =>
                        setExpanded((old) => {
                          const next = new Set(old);
                          if (next.has(goal.id)) next.delete(goal.id);
                          else next.add(goal.id);
                          return next;
                        })
                      }
                    >
                      {open ? (
                        <ChevronDown aria-hidden="true" />
                      ) : (
                        <ChevronRight aria-hidden="true" />
                      )}
                    </Button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={save.isPending}
                        aria-current={
                          selection?.kind === "goal" && selection.id === goal.id
                            ? "true"
                            : undefined
                        }
                        onClick={() => select({ kind: "goal", id: goal.id })}
                        className={cn(
                          "flex min-h-8 w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[13px] focus-visible:outline-primary max-lg:min-h-11",
                          selectedGoal?.id === goal.id && "bg-accent"
                        )}
                      >
                        <Target
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="break-words [overflow-wrap:anywhere]">
                          {goal.name}
                        </span>
                      </button>
                      {goal.milestones.length === 0 && (
                        <p className="px-7 pb-1 text-xs text-muted-foreground">
                          待拆解
                        </p>
                      )}
                    </div>
                  </div>
                  <ul
                    id={`goal-${goal.id}`}
                    hidden={!open}
                    className="ml-9 space-y-1"
                  >
                    {goal.milestones.map((milestone) => (
                      <li key={milestone.id}>
                        <button
                          type="button"
                          disabled={save.isPending}
                          aria-current={
                            selectedMilestone?.id === milestone.id
                              ? "true"
                              : undefined
                          }
                          onClick={() =>
                            select({
                              kind: "milestone",
                              id: milestone.id,
                              goalId: goal.id,
                            })
                          }
                          className={cn(
                            "flex min-h-8 w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[13px] focus-visible:outline-primary max-lg:min-h-11",
                            selectedMilestone?.id === milestone.id &&
                              "bg-accent"
                          )}
                        >
                          <Flag
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="break-words [overflow-wrap:anywhere]">
                            {milestone.name}
                          </span>
                        </button>
                        <p className="px-7 text-xs text-muted-foreground">
                          待拆解
                        </p>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </nav>
        <section
          aria-label="节点详情"
          className="min-w-0 flex-1 p-4 lg:overflow-y-auto lg:p-6"
        >
          {!selection && (
            <p className="text-sm text-muted-foreground">
              选择目标查看详情，或新建一个目标。
            </p>
          )}
          {selection && (
            <div className="max-w-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">
                  {isGoal ? "目标详情" : "里程碑详情"}
                </h2>
                {selection.kind === "goal" && selectedGoal && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={save.isPending}
                    onClick={() =>
                      select({ kind: "new-milestone", goalId: selectedGoal.id })
                    }
                  >
                    <Plus aria-hidden="true" />
                    新建里程碑
                  </Button>
                )}
              </div>
              {!isGoal && (
                <p className="break-words text-xs text-muted-foreground">
                  所属目标：{selectedGoal?.name}
                </p>
              )}
              <NodeForm
                key={JSON.stringify(selection)}
                isGoal={isGoal}
                node={selectedNode}
                pending={save.isPending}
                error={save.error}
                onSubmit={(draft) => save.mutate(draft)}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function NodeForm({
  isGoal,
  node,
  pending,
  error,
  onSubmit,
}: {
  isGoal: boolean;
  node: GoalWithMilestones | Milestone | undefined;
  pending: boolean;
  error: Error | null;
  onSubmit: (draft: Draft) => void;
}) {
  const [name, setName] = useState(node?.name ?? "");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSubmit({
      name,
      details: String(form.get("details") ?? ""),
      date: String(form.get("date") ?? ""),
    });
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={pending} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="plan-name">
            {isGoal ? "目标名称" : "里程碑名称"}
          </Label>
          <Input
            id="plan-name"
            name="name"
            required
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            className="text-base font-medium"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="plan-details">
            {isGoal ? "目标说明" : "验收说明"}
          </Label>
          <Textarea
            id="plan-details"
            name="details"
            maxLength={5000}
            defaultValue={
              (node &&
                ("description" in node
                  ? node.description
                  : node.acceptanceCriteria)) ||
              ""
            }
            className="min-h-28"
          />
        </div>
        <div className="max-w-56 space-y-1.5">
          <Label htmlFor="plan-date">{isGoal ? "目标日期" : "截止日期"}</Label>
          <Input
            id="plan-date"
            name="date"
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            defaultValue={
              (node &&
                ("targetDate" in node ? node.targetDate : node.dueDate)) ||
              ""
            }
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            保存失败，输入已保留。请重试。
          </p>
        )}
        <Button type="submit" size="sm" disabled={pending || !name.trim()}>
          {pending ? "保存中…" : "保存"}
        </Button>
      </fieldset>
    </form>
  );
}
