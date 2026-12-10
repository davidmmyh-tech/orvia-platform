import { createRoute, createRouter, redirect } from "@tanstack/react-router";
import { approvalsRoutes } from "./modules/approvals";
import { billingRoutes } from "./modules/billing";
import { settingsRoutes } from "./modules/settings";
import { teamRoutes } from "./modules/team";
import { rootRoute } from "./root-route";

/** Home sends you to the inbox until the team module has a page. */
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/approvals" });
  },
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  ...teamRoutes,
  ...approvalsRoutes,
  ...billingRoutes,
  ...settingsRoutes,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
