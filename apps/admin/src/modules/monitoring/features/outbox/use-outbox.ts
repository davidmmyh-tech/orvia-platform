import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { outboxQuery } from "../../shared/monitoring-queries";
import { discardOutbox, retryOutbox } from "../../shared/monitoring.service";

/** The outbox, followed while the page is open; retrying a row that stopped, and discarding one after it is confirmed. No markup. */
export function useOutbox() {
  const outbox = useQuery(outboxQuery);
  const [confirming, setConfirming] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: outboxQuery.queryKey });
  const retry = useMutation({ mutationFn: retryOutbox, onSettled: refresh });
  const discard = useMutation({
    mutationFn: discardOutbox,
    onSuccess: () => setConfirming(null),
    onSettled: refresh,
  });

  return {
    outbox,
    retry: (id: string) => retry.mutate(id),
    retryingId: retry.isPending ? retry.variables : null,
    retryError: retry.error,
    confirming,
    askDiscard: (id: string) => {
      discard.reset();
      setConfirming(id);
    },
    cancelDiscard: () => {
      if (!discard.isPending) setConfirming(null);
    },
    discard: () => confirming && discard.mutate(confirming),
    discarding: discard.isPending,
    discardError: discard.error,
  };
}
