import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

export type RetentionOverview = components["schemas"]["RetentionOverviewDto"];
export type RetentionRule = components["schemas"]["RetentionRuleDto"];
export type RetentionRun = components["schemas"]["RetentionRunDto"];
export type RetentionRunPage = components["schemas"]["RetentionRunPageDto"];

/** API calls of the retention module. Hooks and queries call these, never `api` directly. */

export async function getRetention(signal?: AbortSignal): Promise<RetentionOverview> {
  return unwrap(await api.GET("/v1/admin/retention", { signal }));
}

export async function listRetentionRuns(query: { cursor?: string; limit: number }, signal?: AbortSignal): Promise<RetentionRunPage> {
  return unwrap(await api.GET("/v1/admin/retention/runs", { params: { query }, signal }));
}

export async function dryRunRule(ruleId: string): Promise<RetentionRun> {
  return unwrap(await api.POST("/v1/admin/retention/rules/{ruleId}/dry-run", { params: { path: { ruleId } } }));
}
