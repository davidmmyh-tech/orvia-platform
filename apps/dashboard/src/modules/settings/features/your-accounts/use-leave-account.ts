import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { leaveAccount } from "../../shared/settings.service";

/** Leaves an account; waits for the API, then refreshes `me` (accounts and workspaces). No markup. */
export function useLeaveAccount(accountId: string, onLeft: () => void) {
  return useMutation({
    mutationFn: () => leaveAccount(accountId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
      onLeft();
    },
  });
}
