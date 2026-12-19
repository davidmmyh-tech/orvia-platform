/**
 * The admin's monitoring pages: the server overview at `/monitoring`, the logs at
 * `/monitoring/logs` (server-monitoring.md) and the outbox at `/monitoring/outbox` (outbox.md). Admins only.
 */
import { createRoute, redirect } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { ServerOverviewPage } from "./features/server-overview/server-overview.page";
import { ViewLogsPage } from "./features/view-logs/view-logs.page";
import { OutboxPage } from "./features/outbox/outbox.page";
import { MonitoringLayout } from "./shared/monitoring-layout";

/** Admin only, as the API is: an editor is sent to the content. */
const monitoringRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/monitoring",
  beforeLoad: ({ context }) => {
    if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
  },
  component: MonitoringLayout,
});

const overviewRoute = createRoute({
  getParentRoute: () => monitoringRoute,
  path: "/",
  component: ServerOverviewPage,
});

const logsRoute = createRoute({
  getParentRoute: () => monitoringRoute,
  path: "/logs",
  component: ViewLogsPage,
});

const outboxRoute = createRoute({
  getParentRoute: () => monitoringRoute,
  path: "/outbox",
  component: OutboxPage,
});

export const monitoringRoutes = [monitoringRoute.addChildren([overviewRoute, logsRoute, outboxRoute])] as const;
