import { useQuery } from "@tanstack/react-query";
import { getApiHealth } from "../../shared/monitoring.service";

export type { ApiHealth, ServiceStatus } from "../../shared/monitoring.service";

/** Readiness of the API, refreshed every 30 seconds (SETUP.md step 0.6). */
export function useApiHealth() {
  return useQuery({
    queryKey: ["monitoring", "api-health"],
    refetchInterval: 30_000,
    queryFn: ({ signal }) => getApiHealth(signal),
  });
}
