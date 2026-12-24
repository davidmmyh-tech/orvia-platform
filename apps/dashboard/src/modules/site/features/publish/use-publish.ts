import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { storeKey } from "../../shared/site-queries";
import { publishStore, unpublishStore } from "../../shared/site.service";

/** Publishing a store and taking it back. No markup. */

export type PublishAction = "publish" | "unpublish";

/**
 * One of the two changes. It decides what the public sees, so it waits for the API (not
 * optimistic); the store the API answers replaces the one on screen, which is how the result shows.
 */
export function usePublish(workspaceId: string, action: PublishAction, onDone: () => void) {
  const change = useMutation({
    mutationFn: () =>
      action === "publish" ? publishStore(workspaceId) : unpublishStore(workspaceId),
    onSuccess: (store) => {
      queryClient.setQueryData(storeKey(workspaceId), store);
      // Publishing sets the brief's "where to send people" to the store's address, and unpublishing clears it (sites/seo.md): the brief is read again where it is shown. The key is the brief module's (brief-queries.ts).
      void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "brief"] });
      onDone();
    },
    // What stands in the way may have changed since the page was read (a plan ended, staff's switch).
    onError: () =>
      void queryClient.invalidateQueries({ queryKey: storeKey(workspaceId), exact: true }),
  });
  return {
    run: () => change.mutate(),
    pending: change.isPending,
    error: change.error,
    reset: () => change.reset(),
  };
}
