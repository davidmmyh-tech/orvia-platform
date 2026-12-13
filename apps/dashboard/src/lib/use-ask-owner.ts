import { useMutation } from "@tanstack/react-query";
import { ApiError } from "./api";
import { askOwnerForPlan } from "./session.service";

/** "Ask the owner" (trial-and-limits.md): waits for the API. Already asked today counts as done. No markup. */
export function useAskOwner(accountId: string) {
  const ask = useMutation({ mutationFn: () => askOwnerForPlan(accountId) });
  const already = ask.error instanceof ApiError && ask.error.errorCode === "rate_limited";
  return {
    ask: () => ask.mutate(),
    pending: ask.isPending,
    done: ask.isSuccess,
    already,
    error: already ? null : ask.error,
  };
}
