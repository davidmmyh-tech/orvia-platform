import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { anyText } from "@/lib/form/fields";
import { refreshAccount } from "../../shared/account-queries";
import { deleteWorkspace, type Workspace } from "../../shared/account.service";

const deleteSchema = z.object({ password: anyText });
type DeleteValues = z.infer<typeof deleteSchema>;

/** Confirms the password, then deletes the workspace. A wrong password shows under its field. No markup. */
export function useDeleteWorkspace(workspace: Workspace, onDone: () => void) {
  const form = useAppForm<DeleteValues>({
    resolver: zodResolver(deleteSchema),
    defaultValues: { password: "" },
  });
  const remove = useMutation({
    mutationFn: (values: DeleteValues) => deleteWorkspace(workspace.id, values.password),
    onSuccess: async () => {
      await refreshAccount(workspace.accountId);
      onDone();
    },
    onError: (error) => {
      form.resetField("password");
      if (error instanceof ApiError && error.errorCode === "invalid_credentials")
        form.setError("password", { type: "server", message: "account.delete.wrongPassword" });
      else form.setServerErrors(error);
    },
  });
  return {
    form,
    submit: form.handleSubmit((values) => remove.mutate(values)),
    pending: remove.isPending,
    reset: () => form.reset({ password: "" }),
  };
}
