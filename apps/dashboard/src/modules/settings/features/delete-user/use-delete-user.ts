import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { queryClient } from "@/lib/api";
import { anyText } from "@/lib/form/fields";
import { deleteUser, getUserDeletion } from "../../shared/settings.service";

const deleteSchema = z.object({ password: anyText });
type DeleteValues = z.infer<typeof deleteSchema>;

/**
 * "Delete my user": loads what goes (while open), confirms the password, then deletes. A member
 * is signed out at once (`onDeleted`); an admin's accounts are scheduled (`onScheduled`). No markup.
 */
export function useDeleteUser(
  open: boolean,
  { onDeleted, onScheduled }: { onDeleted: () => void; onScheduled: () => void },
) {
  const preview = useQuery({
    queryKey: ["me", "deletion"],
    queryFn: ({ signal }) => getUserDeletion(signal),
    enabled: open,
  });
  const form = useAppForm<DeleteValues>({
    resolver: zodResolver(deleteSchema),
    defaultValues: { password: "" },
  });
  const remove = useMutation({
    mutationFn: (values: DeleteValues) => deleteUser(values.password),
    onSuccess: async (result) => {
      if (result === "deleted") {
        queryClient.clear();
        return onDeleted();
      }
      await queryClient.invalidateQueries();
      onScheduled();
    },
    onError: (error) => {
      form.resetField("password");
      if (error instanceof ApiError && error.errorCode === "invalid_credentials")
        form.setError("password", { type: "server", message: "settings.deleteUser.wrongPassword" });
      else form.setServerErrors(error);
    },
  });
  return {
    preview,
    form,
    submit: form.handleSubmit((values) => remove.mutate(values)),
    pending: remove.isPending,
    reset: () => form.reset({ password: "" }),
  };
}
