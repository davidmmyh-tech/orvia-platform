import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { campaignQuery } from "@/modules/campaigns";
import { planQuery } from "../../shared/plan-queries";
import { useState } from "react";
import { briefOf, briefOrNone, storyboardProblem, type TaskBrief } from "../../shared/brief";
import { usePlanAnswers } from "../../shared/use-plan-answers";
import type { CampaignStyle } from "../../shared/campaign-styles";
import { editPlanDirection, editPlanTask, type Plan, type PlanTask, removePlanTask, retryPlanTask } from "../../shared/plan.service";
import { planDirectionSchema, type PlanDirectionValues, planTaskSchema, type PlanTaskValues } from "./plan-task.schema";

const codeOf = (error: unknown) => (error ? (error instanceof ApiError ? error.errorCode : "unknown") : null);

/**
 * A campaign's plan (plan-and-tasks.md): reading it, asking the Team chat, removing a task,
 * approving, and running a failed task again. Every change answers the whole plan, which is shown as saved. No markup.
 */
export function usePlan(workspaceId: string, campaignId: string) {
  const plan = useQuery(planQuery(workspaceId, campaignId));
  // Whether the campaign is created (every task approved, its posts on the calendar) is the campaign's state, the API's answer: read once the plan is approved, and again with it (`show`).
  const campaign = useQuery({ ...campaignQuery(workspaceId, campaignId), enabled: plan.data?.status === "approved" });
  const { show, draft, approve } = usePlanAnswers(workspaceId, campaignId);
  const remove = useMutation({ mutationFn: (taskId: string) => removePlanTask(workspaceId, campaignId, taskId), onSuccess: show });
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
    /** The campaign is created: its posts are on the calendar. */
    created: plan.data?.status === "approved" && campaign.data?.state === "created",
    /** The Team chat is writing: it can take a minute. */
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

/**
 * Changing one task of a draft plan: its text as a form, and what was decided for it (its brief)
 * edited beside it and sent with it only when the person changed it. A storyboard that cannot be
 * made (no scene, a scene with nothing to start from) is said before sending. No markup.
 */
export function usePlanTaskForm(workspaceId: string, campaignId: string, task: PlanTask, onSaved: (plan: Plan) => void) {
  const form = useAppForm<PlanTaskValues>({ resolver: zodResolver(planTaskSchema), defaultValues: { what: task.what } });
  const [brief, setBrief] = useState<TaskBrief | null>(() => briefOf(task.brief));
  const [touched, setTouched] = useState(false);
  const [problem, setProblem] = useState<ReturnType<typeof storyboardProblem>>(null);
  const save = useMutation({
    mutationFn: ({ what }: PlanTaskValues) => editPlanTask(workspaceId, campaignId, task.id, what, touched ? (briefOrNone(brief) ?? {}) : undefined),
    onSuccess: onSaved,
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    brief,
    setBrief: (next: TaskBrief) => {
      setBrief(next);
      setTouched(true);
      setProblem(null);
    },
    /** Why the storyboard cannot be saved as it is, once the person tried. */
    problem,
    submit: form.handleSubmit((values) => {
      // An emptied storyboard is no storyboard: the brief is cleared. One with scenes must be makeable.
      const board = touched && brief?.video && brief.video.scenes.length > 0 ? storyboardProblem(brief.video, true) : null;
      setProblem(board);
      if (!board) save.mutate(values);
    }),
    pending: save.isPending,
  };
}

/** Writing a draft plan's direction: the form, and saving it. An empty one clears it. No markup. */
export function usePlanDirectionForm(workspaceId: string, campaignId: string, direction: string, style: CampaignStyle | null, onSaved: (plan: Plan) => void) {
  const form = useAppForm<PlanDirectionValues>({ resolver: zodResolver(planDirectionSchema), defaultValues: { direction, style: style ?? undefined } });
  const save = useMutation({
    mutationFn: (values: PlanDirectionValues) => editPlanDirection(workspaceId, campaignId, values.direction, values.style),
    onSuccess: onSaved,
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}
