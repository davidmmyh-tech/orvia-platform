import { useMutation, useQuery } from "@tanstack/react-query";
import { accountDeletionQuery, refreshAccount } from "../../shared/account-queries";
import { cancelAccountDeletion } from "../../shared/account.service";

/** The scheduled deletion, and canceling it. Waits for the API. No markup. */
export function useCancelDeletion(accountId: string, onCanceled: () => void) {
  const deletion = useQuery(accountDeletionQuery(accountId));
  const cancel = useMutation({
    mutationFn: () => cancelAccountDeletion(accountId),
    onSuccess: async () => {
      await refreshAccount(accountId);
      onCanceled();
    },
  });
  return { deletion, cancel };
}
