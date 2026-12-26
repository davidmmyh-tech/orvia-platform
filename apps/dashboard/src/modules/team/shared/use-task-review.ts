import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { waitingKey } from "@/lib/review/waiting-key";
import { changeNoteSchema, type ChangeNoteValues, previewNoteSchema } from "./change-note.schema";
import { retryPlanTask } from "./plan.service";
import { approveTask, askTaskChanges, discardTask, previewAgain, retryOwnTask, type TaskWork } from "./task.service";

/**
 * Reviewing one task's draft (plan-and-tasks.md, Reviewing a draft): approving it, or sending it
 * back with a note (all of it, or one picture of a Designer's set). After either, everything that shows the team's work in this workspace is
 * read again: the room's counts, each role's work, the campaign and its plan. For work asked of
 * the Product designer there are three more: another preview (with a note, if the person has
 * one), running it again, discarding it. Running again is also for a campaign's task that failed or
 * is paused (`campaignId`), as on its plan. `onApproved` is told the task once the API approved it
 * (where a draft is reviewed in the place it is for, that place takes it then). No markup.
 */
export function useTaskReview(workspaceId: string, taskId: string, onSent?: () => void, onApproved?: (approved: TaskWork) => void, campaignId: string | null = null) {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: waitingKey(workspaceId) });
    for (const part of ["team", "campaigns"]) void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, part] });
  };
  const approve = useMutation({ mutationFn: () => approveTask(workspaceId, taskId), onSuccess: (approved) => onApproved?.(approved), onSettled: refresh });
  // A campaign's task is run again through its plan (the API's rule, `plan_retryTask`); work asked for directly through its own route.
  const own = useMutation({ mutationFn: async (what: "retry" | "discard"): Promise<void> => void (await (what === "discard" ? discardTask(workspaceId, taskId) : campaignId ? retryPlanTask(workspaceId, campaignId, taskId) : retryOwnTask(workspaceId, taskId))), onSettled: refresh });
  const againForm = useAppForm<ChangeNoteValues>({ resolver: zodResolver(previewNoteSchema), defaultValues: { note: "" } });
  const again = useMutation({
    mutationFn: ({ note }: ChangeNoteValues) => previewAgain(workspaceId, taskId, note),
    onSuccess: () => {
      againForm.reset();
      onSent?.();
    },
    onError: (error) => againForm.setServerErrors(error),
    onSettled: refresh,
  });
  const form = useAppForm<ChangeNoteValues>({ resolver: zodResolver(changeNoteSchema), defaultValues: { note: "" } });
  const ask = useMutation({
    mutationFn: ({ note, picture }: ChangeNoteValues & { picture?: number }) => askTaskChanges(workspaceId, taskId, note, picture),
    onSuccess: () => {
      form.reset();
      onSent?.();
    },
    onError: (error) => form.setServerErrors(error),
    onSettled: refresh,
  });
  return {
    approve: () => approve.mutate(),
    approving: approve.isPending,
    /** Running a failed or paused task again; for work asked for directly, also dropping it. */
    act: (what: "retry" | "discard") => {
      approve.reset();
      own.mutate(what);
    },
    /** Which of the two is running. */
    acting: own.isPending ? own.variables : null,
    /** Another preview of a 3D model: the form of its note, which may be empty, and sending it. */
    againForm,
    submitAgain: againForm.handleSubmit((values) => again.mutate(values)),
    askingAgain: again.isPending,
    /** An errorCode to show, when approving or one of the two failed. */
    error: [approve.error, own.error].flatMap((error) => (error ? [error instanceof ApiError ? error.errorCode : "unknown"] : []))[0] ?? null,
    form,
    /** Sends the note: for the whole draft, or for one picture of a set (its place, from 1). */
    submit: (picture?: number) => form.handleSubmit((values) => ask.mutate({ ...values, picture })),
    asking: ask.isPending,
    /** One of them is on its way: nothing else is asked meanwhile. */
    busy: approve.isPending || own.isPending || again.isPending || ask.isPending,
  };
}
export type TaskReview = ReturnType<typeof useTaskReview>;
