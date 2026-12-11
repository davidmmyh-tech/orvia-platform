import { useQuery } from "@tanstack/react-query";
import { overviewQuery } from "../../shared/monitoring-queries";
import { overallState } from "./server-overview.schema";

/** The live overview, polled every 5 s while the tab is visible. */
export function useServerOverview() {
  const query = useQuery(overviewQuery);
  return {
    overview: query.data,
    isPending: query.isPending,
    error: query.error,
    /** A poll failed, but the last answer is still on screen. */
    isStale: query.isError && query.data !== undefined,
    overall: overallState(query.data?.rules ?? []),
  };
}
