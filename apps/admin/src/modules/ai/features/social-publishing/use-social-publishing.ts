import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { retrySocialPost, type SocialNumbers, socialNumbersQuery } from "../../shared/social.service";

/**
 * Social publishing for staff (social-publishing.md): reading the numbers and sending a post
 * again. The retry answers the whole view, which is shown as saved. No markup.
 */
export function useSocialPublishing() {
  const queryClient = useQueryClient();
  const numbers = useQuery(socialNumbersQuery);
  const retry = useMutation({ mutationFn: retrySocialPost, onSuccess: (saved: SocialNumbers) => queryClient.setQueryData(socialNumbersQuery.queryKey, saved) });
  return {
    numbers,
    /** The post being sent again now. */
    retrying: retry.isPending ? retry.variables : null,
    retry: (postId: string) => retry.mutate(postId),
    /** Why the last "Send again" was refused. */
    retryError: retry.error,
  };
}
