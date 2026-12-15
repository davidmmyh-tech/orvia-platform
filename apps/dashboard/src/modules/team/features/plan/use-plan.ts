import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvia/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { planQuery } from "../../shared/plan-queries";
import { approvePlan, draftPlan, editPlanTask, type Plan, type PlanTask, removePlanTask } from "../../shared/plan.service";
import { planTaskSchema, type PlanTaskValues } from "./plan-task.schema";

const codeOf = (error: unknown) => (error ? (error instanceof ApiError ? error.errorCode : "unknown") : null);

/**
 * A campaign's plan (plan-and-tasks.md): reading it, asking the Strategist, removing a task and
 * approving. Every change answers the whole plan, which is shown as saved. No markup.
 */
export function usePlan(workspaceId: string, campaignId: string) {
  const queryClient = useQueryClient();
  const plan = useQuery(planQuery(workspaceId, campaignId));
  const show = (saved: Plan) => {
    queryClient.setQueryData(planQuery(workspaceId, campaignId).queryKey, saved);
    // The campaign's credits and state follow its plan.
    void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "campaigns"], exact: false, predicate: (query) => query.queryKey.at(-1) !== "plan" });
  };
  const draft = useMutation({ mutationFn: () => draftPlan(workspaceId, campaignId), onSuccess: show });
  const remove = useMutation({ mutationFn: (taskId: string) => removePlanTask(workspaceId, campaignId, taskId), onSuccess: show });
  const approve = useMutation({ mutationFn: () => approvePlan(workspaceId, campaignId), onSuccess: show });
  const reset = () => {
    draft.reset();
    remove.reset();
    approve.reset();
  };
  return {
    plan,
    notFound: plan.error instanceof ApiError && plan.error.status === 404,
    /** The Strategist is writing: it can take a minute. */
    drafting: draft.isPending,
    ask: () => {
      reset();
      draft.mutate();
    },
    /** The task being removed now. */
    removing: remove.isPending ? remove.variables : null,
    remove: (taskId: string) => {
      reset();
      remove.mutate(taskId);
    },
    approving: approve.isPending,
    approve: () => {
      reset();
      approve.mutate();
    },
    /** An errorCode to show, when the last action failed. */
    error: codeOf(draft.error) ?? codeOf(remove.error) ?? codeOf(approve.error),
    /** The plan as an edit saved it. */
    show,
  };
}

/** Changing what one task of a draft plan asks for: the form, and saving it. No markup. */
export function usePlanTaskForm(workspaceId: string, campaignId: string, task: PlanTask, onSaved: (plan: Plan) => void) {
  const form = useAppForm<PlanTaskValues>({ resolver: zodResolver(planTaskSchema), defaultValues: { what: task.what } });
  const save = useMutation({
    mutationFn: ({ what }: PlanTaskValues) => editPlanTask(workspaceId, campaignId, task.id, what),
    onSuccess: onSaved,
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}
