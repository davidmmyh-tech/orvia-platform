/** API calls of the alerts module (staff-alerts.md). Hooks and queries call these, never `api` directly. */
import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

export type StaffAlert = components["schemas"]["StaffAlertDto"];

/** The alerts not dismissed yet, newest first. */
export async function listAlerts(signal?: AbortSignal): Promise<StaffAlert[]> {
  return unwrap(await api.GET("/v1/admin/alerts", { signal })).alerts;
}

export async function dismissAlert(alertId: string): Promise<void> {
  unwrap(await api.POST("/v1/admin/alerts/{alertId}/dismiss", { params: { path: { alertId } } }));
}
