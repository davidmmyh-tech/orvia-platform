import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { importHistoryAgain, type SocialAnalytics, socialAnalyticsQuery } from "../../shared/social-analytics.service";

/**
 * Social analytics for staff (social-analytics.md): reading the numbers and bringing a failed
 * history in again. The import answers the whole view, which is shown as saved. No markup.
 */
export function useSocialAnalytics() {
  const queryClient = useQueryClient();
  const numbers = useQuery(socialAnalyticsQuery);
  const again = useMutation({ mutationFn: importHistoryAgain, onSuccess: (saved: SocialAnalytics) => queryClient.setQueryData(socialAnalyticsQuery.queryKey, saved) });
  return {
    numbers,
    /** The channel account whose history is being asked for now. */
    importing: again.isPending ? again.variables : null,
    importAgain: (socialAccountId: string) => again.mutate(socialAccountId),
    /** Why the last "Import again" was refused. */
    importError: again.error,
  };
}
