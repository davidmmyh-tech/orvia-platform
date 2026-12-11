import { createRoute } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { ApiHealthPage } from "./features/api-health/api-health.page";

const apiHealthRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/monitoring",
  component: ApiHealthPage,
});

export const monitoringRoutes = [apiHealthRoute] as const;
