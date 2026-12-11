import { isErrorResponse } from "@orvia/api-client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type ServiceStatus = { name: string; up: boolean };
export type ApiHealth = { state: "ok" | "down" | "unreachable"; services: ServiceStatus[] };

/** Readiness of the API, refreshed every 30 seconds (SETUP.md step 0.6). */
export function useApiHealth() {
  return useQuery({
    queryKey: ["monitoring", "api-health"],
    refetchInterval: 30_000,
    queryFn: async ({ signal }): Promise<ApiHealth> => {
      try {
        const { data, error, response } = await api.GET("/health/ready", { signal });
        if (response.ok && data) return { state: "ok", services: data.data.services };
        // A 503 lists each service that is down in `details`.
        const down = isErrorResponse(error) ? (error.details ?? []) : [];
        return {
          state: "down",
          services: down.map((detail) => ({ name: detail.field, up: false })),
        };
      } catch {
        return { state: "unreachable", services: [] };
      }
    },
  });
}
