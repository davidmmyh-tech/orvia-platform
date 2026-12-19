/** The CMS's reads with their cache keys, and what is read again after a publish or a rollback. */
import type { ContentKey } from "@orvistra/content/schemas";
import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { getEntry, type LandingRefresh, listRefreshes, listEntries, listVersions, type PublishResult } from "./cms.service";

export const entriesQuery = queryOptions({
  queryKey: ["cms", "entries"],
  queryFn: ({ signal }) => listEntries(signal),
});

export const entryQuery = (key: ContentKey) =>
  queryOptions({
    queryKey: ["cms", "entry", key],
    // The editor must start from the latest draft, so a save is based on it.
    staleTime: 0,
    queryFn: ({ signal }) => getEntry(key, signal),
  });

export const versionsQuery = (key: ContentKey) =>
  queryOptions({
    queryKey: ["cms", "versions", key],
    queryFn: ({ signal }) => listVersions(key, signal),
  });

const isActive = (refresh: LandingRefresh) => refresh.status === "queued" || refresh.status === "running";

export const refreshesQuery = queryOptions({
  queryKey: ["cms", "refreshes"],
  queryFn: ({ signal }) => listRefreshes(signal),
  // Follows a refresh while it is queued or running.
  refetchInterval: (query) => (query.state.data?.some(isActive) ? 5_000 : false),
});

/** After a publish or rollback: the entry as the API has it, and every list it changes. */
export async function afterPublish(key: ContentKey, result: PublishResult): Promise<void> {
  queryClient.setQueryData(entryQuery(key).queryKey, result.entry);
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: entriesQuery.queryKey }),
    queryClient.invalidateQueries({ queryKey: versionsQuery(key).queryKey }),
    queryClient.invalidateQueries({ queryKey: refreshesQuery.queryKey }),
  ]);
}
