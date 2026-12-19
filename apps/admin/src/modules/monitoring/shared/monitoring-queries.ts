/** The monitoring module's reads with their cache keys, and how often each is asked again. */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { getOutbox, getOverview, type LogLevel, listLogs } from "./monitoring.service";

/** The API samples every 5 s; polling faster shows nothing new. Paused while the tab is hidden. */
export const LIVE_REFRESH_MS = 5_000;

export const overviewQuery = queryOptions({
  queryKey: ["monitoring", "overview"],
  queryFn: ({ signal }) => getOverview(signal),
  refetchInterval: LIVE_REFRESH_MS,
});

/** The log lines, a page at a time, newest first. Each page's cursor comes from the one before it. */
export const logsQuery = (query: { level: LogLevel; q: string; limit: number }) =>
  infiniteQueryOptions({
    queryKey: ["monitoring", "logs", query],
    queryFn: ({ pageParam, signal }) => listLogs({ ...query, before: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

/** The outbox, followed like the overview while the page is open. */
export const outboxQuery = queryOptions({
  queryKey: ["monitoring", "outbox"],
  queryFn: ({ signal }) => getOutbox(signal),
  refetchInterval: LIVE_REFRESH_MS,
});
