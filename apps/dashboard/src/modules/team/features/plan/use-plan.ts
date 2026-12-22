import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { planQuery } from "../../shared/plan-queries";
import { approvePlan, draftPlan, editPlanTask, type Plan, type PlanTask, removePlanTask, retryPlanTask } from "../../shared/plan.service";
import { planTaskSchema, type PlanTaskValues } from "./plan-task.schema";

const codeOf = (error: unknown) => (error ? (error instanceof ApiError ? error.errorCode : "unknown") : null);

/**
 * A campaign's plan (plan-and-tasks.md): reading it, asking the Team lead, removing a task,
 * approving, and running a failed task again. Every change answers the whole plan, which is shown as saved. No markup.
 */
export function usePlan(workspaceId: string, campaignId: string) {
  const queryClient = useQueryClient();
  const plan = useQuery(planQuery(workspaceId, campaignId));
  const show = (saved: Plan) => {
    queryClient.setQueryData(planQuery(workspaceId, campaignId).queryKey, saved);
    // The campaign's credits and state follow its plan.
    void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "campaigns"], exact: false, predicate: (query) => query.queryKey.at(-1) !== "plan" });
  };
  const draft = useMutation({ mutationFn: (note: string) => draftPlan(workspaceId, campaignId, note), onSuccess: show });
  const remove = useMutation({ mutationFn: (taskId: string) => removePlanTask(workspaceId, campaignId, taskId), onSuccess: show });
  const approve = useMutation({ mutationFn: () => approvePlan(workspaceId, campaignId), onSuccess: show });
  const retry = useMutation({ mutationFn: (taskId: string) => retryPlanTask(workspaceId, campaignId, taskId), onSuccess: show });
  const reset = () => {
    draft.reset();
    remove.reset();
    approve.reset();
    retry.reset();
  };
  return {
    plan,
    notFound: plan.error instanceof ApiError && plan.error.status === 404,
    /** The Team lead is writing: it can take a minute. */
    drafting: draft.isPending,
    /** Asks again; with a note, the draft as it is is changed by it. */
    ask: (note = "") => {
      reset();
      draft.mutate(note);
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
    /** The failed task being queued again now. */
    retrying: retry.isPending ? retry.variables : null,
    retry: (taskId: string) => {
      reset();
      retry.mutate(taskId);
    },
    /** An errorCode to show, when the last action failed. */
    error: codeOf(draft.error) ?? codeOf(remove.error) ?? codeOf(approve.error) ?? codeOf(retry.error),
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
