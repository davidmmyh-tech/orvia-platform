import { useMutation } from "@tanstack/react-query";
import { queryClient } from "./api";
import { meQuery } from "./session";
import { cancelRecovery } from "./session.service";

/** "This wasn't me": cancels the recovery request on the account the user owns. Waits for the API. No markup. */
export function useCancelRecovery() {
  const cancel = useMutation({
    mutationFn: cancelRecovery,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  });
  return {
    cancel: () => cancel.mutate(),
    pending: cancel.isPending,
    done: cancel.isSuccess,
    error: cancel.error,
  };
}
