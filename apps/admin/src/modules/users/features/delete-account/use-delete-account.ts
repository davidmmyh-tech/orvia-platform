import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { forgetAccount } from "../../shared/customers-queries";
import { deleteCustomerAccount } from "../../shared/users.service";
import { deleteAccountSchema, type DeleteAccountValues, emptyDeleteAccount } from "./delete-account.schema";

/** Deleting an account at once: it cannot be undone, so it waits for the API. `onDeleted` leaves its page. No markup. */
export function useDeleteAccount(accountId: string, onDeleted: () => void) {
  const form = useAppForm<DeleteAccountValues>({ resolver: zodResolver(deleteAccountSchema), defaultValues: emptyDeleteAccount });
  const remove = useMutation({
    mutationFn: () => deleteCustomerAccount(accountId),
    onSuccess: () => {
      onDeleted();
      void forgetAccount(accountId);
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit(() => remove.mutate()),
    pending: remove.isPending,
    reset: () => {
      form.reset(emptyDeleteAccount);
      remove.reset();
    },
  };
}
