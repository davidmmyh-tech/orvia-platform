import { isErrorResponse } from "@orvia/api-client";
import { api } from "@/lib/api";

export type ServiceStatus = { name: string; up: boolean };
export type ApiHealth = { state: "ok" | "down" | "unreachable"; services: ServiceStatus[] };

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
