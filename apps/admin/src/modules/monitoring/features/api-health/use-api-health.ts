import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type ServiceStatus = { name: string; up: boolean };
export type ApiHealth = { state: "ok" | "down" | "unreachable"; services: ServiceStatus[] };

type ReadinessBody = {
  status?: string;
  info?: Record<string, { status: string }>;
  error?: Record<string, { status: string }>;
};

function toServices(body: ReadinessBody | undefined): ServiceStatus[] {
  const entries = { ...body?.info, ...body?.error };
  return Object.entries(entries).map(([name, value]) => ({ name, up: value.status === "up" }));
}

/** Readiness of the API, refreshed every 30 seconds (SETUP.md step 0.6). */
export function useApiHealth() {
  return useQuery({
    queryKey: ["monitoring", "api-health"],
    refetchInterval: 30_000,
    queryFn: async ({ signal }): Promise<ApiHealth> => {
      try {
        // A 503 still carries the per-service result, in `error`.
        const { data, error, response } = await api.GET("/health/ready", { signal });
        const body = (response.ok ? data : error) as ReadinessBody | undefined;
        return { state: response.ok ? "ok" : "down", services: toServices(body) };
      } catch {
        return { state: "unreachable", services: [] };
      }
    },
  });
}
