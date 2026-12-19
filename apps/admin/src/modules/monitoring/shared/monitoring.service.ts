import { type components, isErrorResponse } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

export type ServiceStatus = { name: string; up: boolean };
export type ApiHealth = { state: "ok" | "down" | "unreachable"; services: ServiceStatus[] };

export type MonitoringOverview = components["schemas"]["MonitoringOverviewDto"];
export type MonitoringSample = components["schemas"]["MonitoringSampleDto"];
export type RuleStatus = components["schemas"]["RuleStatusDto"];
export type RuleId = components["schemas"]["MonitoringRuleId"];
export type LogEntry = components["schemas"]["LogEntryDto"];
export type LogLevel = components["schemas"]["LogLevel"];
export type LogPage = components["schemas"]["LogPageDto"];
export type LogsQuery = { level: LogLevel; q?: string; before?: string; limit: number };
export type OutboxPage = components["schemas"]["OutboxPageDto"];
export type OutboxMessage = components["schemas"]["OutboxMessageDto"];

/** API calls of the monitoring module. Hooks and queries call these, never `api` directly. */

/** API readiness. Never throws: a 503 is "down" with the services that are down, no answer is "unreachable". */
export async function getApiHealth(signal?: AbortSignal): Promise<ApiHealth> {
  try {
    const { data, error, response } = await api.GET("/health/ready", { signal });
    if (response.ok && data) return { state: "ok", services: data.data.services };
    // A 503 lists each service that is down in `details`.
    const down = isErrorResponse(error) ? (error.details ?? []) : [];
    return { state: "down", services: down.map((detail) => ({ name: detail.field, up: false })) };
  } catch {
    return { state: "unreachable", services: [] };
  }
}

export async function getOverview(signal?: AbortSignal): Promise<MonitoringOverview> {
  return unwrap(await api.GET("/v1/admin/monitoring/overview", { signal }));
}

/** One page of recent log lines, newest first. Pass the previous page's nextCursor as `before` for older lines. */
export async function listLogs({ level, q, before, limit }: LogsQuery, signal?: AbortSignal): Promise<LogPage> {
  const query = { level, limit, q: q || undefined, before: before === undefined ? undefined : Number(before) };
  return unwrap(await api.GET("/v1/admin/monitoring/logs", { params: { query }, signal }));
}

/** The outbox: its numbers and the rows that stopped being tried (outbox.md). */
export async function getOutbox(signal?: AbortSignal): Promise<OutboxPage> {
  return unwrap(await api.GET("/v1/admin/monitoring/outbox", { signal }));
}

export async function retryOutbox(id: string): Promise<void> {
  unwrap(await api.POST("/v1/admin/monitoring/outbox/{id}/retry", { params: { path: { id } } }));
}

export async function discardOutbox(id: string): Promise<void> {
  unwrap(await api.POST("/v1/admin/monitoring/outbox/{id}/discard", { params: { path: { id } } }));
}
