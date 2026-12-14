import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { type AccountExport, getLatestExport, requestExport } from "./account.service";

/** How often the page asks while the worker prepares the export. */
export const EXPORT_POLL_MS = 3_000;

const exportKey = (accountId: string) => ["accounts", accountId, "export"] as const;
const preparing = (found: AccountExport | null | undefined) => found?.status === "queued" || found?.status === "building";

/**
 * The account's export: its newest one, asked again every few seconds while it is being
 * prepared, and asking for a new one. No markup.
 */
export function useAccountExport(accountId: string) {
  const latest = useQuery({
    queryKey: exportKey(accountId),
    queryFn: ({ signal }) => getLatestExport(accountId, signal),
    refetchInterval: (query) => (preparing(query.state.data) ? EXPORT_POLL_MS : false),
  });
  const request = useMutation({
    mutationFn: () => requestExport(accountId),
    onSuccess: (started) => queryClient.setQueryData(exportKey(accountId), started),
  });
  return {
    current: latest.data ?? null,
    preparing: preparing(latest.data),
    request: () => request.mutate(),
    requesting: request.isPending,
    error: request.error,
  };
}
