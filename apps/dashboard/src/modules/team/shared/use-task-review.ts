import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { changeNoteSchema, type ChangeNoteValues, previewNoteSchema } from "./change-note.schema";
import { approveTask, askTaskChanges, discardTask, previewAgain, retryOwnTask } from "./task.service";

/**
 * Reviewing one task's draft (plan-and-tasks.md, Reviewing a draft): approving it, or sending it
 * back with a note (all of it, or one picture of a Designer's set). After either, everything that shows the team's work in this workspace is
 * read again: the room's counts, each role's work, the campaign and its plan. For work asked of
 * the Product designer there are three more: another preview (with a note, if the person has
 * one), running it again, discarding it. No markup.
 */
export function useTaskReview(workspaceId: string, taskId: string, onSent?: () => void) {
  const queryClient = useQueryClient();
  const refresh = () => {
    for (const part of ["team", "campaigns"]) void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, part] });
  };
  const approve = useMutation({ mutationFn: () => approveTask(workspaceId, taskId), onSettled: refresh });
  const own = useMutation({ mutationFn: (what: "retry" | "discard") => (what === "retry" ? retryOwnTask : discardTask)(workspaceId, taskId), onSettled: refresh });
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
    /** Work asked for directly: running a failed one again, dropping it. */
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
  };
}
