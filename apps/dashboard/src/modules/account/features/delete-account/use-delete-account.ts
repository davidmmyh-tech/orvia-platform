import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { anyText } from "@/lib/form/fields";
import { accountDeletionQuery, refreshAccount } from "../../shared/account-queries";
import { requestAccountDeletion } from "../../shared/account.service";

const deleteSchema = z.object({ password: anyText });
type DeleteValues = z.infer<typeof deleteSchema>;

/** Loads what goes (while open), confirms the password, then schedules the deletion. No markup. */
export function useDeleteAccount(accountId: string, open: boolean, onScheduled: () => void) {
  const preview = useQuery({ ...accountDeletionQuery(accountId), enabled: open });
  const form = useAppForm<DeleteValues>({
    resolver: zodResolver(deleteSchema),
    defaultValues: { password: "" },
  });
  const request = useMutation({
    mutationFn: (values: DeleteValues) => requestAccountDeletion(accountId, values.password),
    onSuccess: async () => {
      await refreshAccount(accountId);
      onScheduled();
    },
    onError: (error) => {
      form.resetField("password");
      if (error instanceof ApiError && error.errorCode === "invalid_credentials")
        form.setError("password", {
          type: "server",
          message: "account.deleteAccount.wrongPassword",
        });
      else form.setServerErrors(error);
    },
  });
  return {
    preview,
    form,
    submit: form.handleSubmit((values) => request.mutate(values)),
    pending: request.isPending,
    reset: () => form.reset({ password: "" }),
  };
}
