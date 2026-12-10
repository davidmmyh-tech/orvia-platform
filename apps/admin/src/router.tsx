import { createRoute, createRouter, redirect } from "@tanstack/react-router";
import { cmsRoutes } from "./modules/cms";
import { flagsRoutes } from "./modules/flags";
import { monitoringRoutes } from "./modules/monitoring";
import { usersRoutes } from "./modules/users";
import { rootRoute } from "./root-route";

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/monitoring" });
  },
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  ...cmsRoutes,
  ...flagsRoutes,
  ...usersRoutes,
  ...monitoringRoutes,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
