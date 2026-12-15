import { queryOptions } from "@tanstack/react-query";
import { getPlan, type Plan } from "./plan.service";

/** How often the plan is read again while its tasks move: quickly while one runs or is about to, slowly while one is paused. */
const RUNNING_MS = 5_000;
const PAUSED_MS = 60_000;
export function planRefreshMs(plan: Plan | undefined): number | false {
  if (!plan) return false;
  if (plan.tasks.some((task) => task.status === "working" || task.status === "changes_requested" || (task.status === "queued" && !task.error))) return RUNNING_MS;
  return plan.tasks.some((task) => task.status === "queued") ? PAUSED_MS : false;
}

/** A campaign's plan, with its cache key (under the workspace's campaigns, so they are refreshed together). */
export const planQuery = (workspaceId: string, campaignId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "campaigns", campaignId, "plan"],
    queryFn: ({ signal }) => getPlan(workspaceId, campaignId, signal),
    // Whether the Strategist can be asked follows who is hired, which changes on another page: read again on every visit.
    staleTime: 0,
    // The worker moves the tasks: the page follows without a reload, and stops asking once nothing can move.
    refetchInterval: (query) => planRefreshMs(query.state.data),
  });
