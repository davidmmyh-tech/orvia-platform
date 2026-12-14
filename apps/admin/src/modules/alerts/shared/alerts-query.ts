import { queryOptions } from "@tanstack/react-query";
import { listAlerts } from "./alerts.service";

/** Asked again every minute, so an alert raised while a page is open shows without a reload. */
export const alertsQuery = queryOptions({
  queryKey: ["staff-alerts"],
  queryFn: ({ signal }) => listAlerts(signal),
  refetchInterval: 60_000,
});
