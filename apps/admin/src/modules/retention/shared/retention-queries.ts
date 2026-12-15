/** The retention module's reads with their cache keys: the rules, and the run history a page at a time. */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { getRetention, listRetentionRuns } from "./retention.service";

export type { RetentionOverview, RetentionRule, RetentionRun } from "./retention.service";

export const retentionQuery = queryOptions({
  queryKey: ["retention", "overview"],
  queryFn: ({ signal }) => getRetention(signal),
});

const RUNS_PER_PAGE = 20;

/** Runs of every rule, newest first, a page at a time. */
export const retentionRunsQuery = infiniteQueryOptions({
  queryKey: ["retention", "runs"],
  queryFn: ({ pageParam, signal }) => listRetentionRuns({ cursor: pageParam, limit: RUNS_PER_PAGE }, signal),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (last) => last.nextCursor ?? undefined,
});
