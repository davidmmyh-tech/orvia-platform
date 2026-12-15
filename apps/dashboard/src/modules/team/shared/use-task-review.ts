import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvia/api-client/form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { changeNoteSchema, type ChangeNoteValues } from "./change-note.schema";
import { approveTask, askTaskChanges } from "./task.service";

/**
 * Reviewing one task's draft (plan-and-tasks.md, Reviewing a draft): approving it, or sending it
 * back with a note. After either, everything that shows the team's work in this workspace is
 * read again: the room's counts, each role's work, the campaign and its plan. No markup.
 */
export function useTaskReview(workspaceId: string, taskId: string, onSent?: () => void) {
  const queryClient = useQueryClient();
  const refresh = () => {
    for (const part of ["team", "campaigns"]) void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, part] });
  };
  const approve = useMutation({ mutationFn: () => approveTask(workspaceId, taskId), onSettled: refresh });
  const form = useAppForm<ChangeNoteValues>({ resolver: zodResolver(changeNoteSchema), defaultValues: { note: "" } });
  const ask = useMutation({
    mutationFn: ({ note }: ChangeNoteValues) => askTaskChanges(workspaceId, taskId, note),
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
    /** An errorCode to show, when approving failed. */
    error: approve.error ? (approve.error instanceof ApiError ? approve.error.errorCode : "unknown") : null,
    form,
    submit: form.handleSubmit((values) => ask.mutate(values)),
    asking: ask.isPending,
  };
}
