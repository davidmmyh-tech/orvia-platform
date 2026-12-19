import { useMutation } from "@tanstack/react-query";
import { refreshStores } from "../../shared/sites-queries";
import { closeStoreReport } from "../../shared/sites.service";

/**
 * Closing a report: staff are done with it. It waits for the API, then the lists and the numbers
 * are read again, so the report leaves the open list. `closing` is the report being closed, for
 * its row's button. No markup.
 */
export function useCloseReport() {
  const close = useMutation({ mutationFn: (reportId: string) => closeStoreReport(reportId), onSuccess: () => refreshStores() });
  return { close: (reportId: string) => close.mutate(reportId), closing: close.isPending ? close.variables : undefined, failedFor: close.isError ? close.variables : undefined, error: close.error };
}
