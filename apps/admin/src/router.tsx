import { createRoute, createRouter, redirect } from "@tanstack/react-router";
import { authRoutes } from "./modules/auth";
import { cmsRoutes } from "./modules/cms";
import { flagsRoutes } from "./modules/flags";
import { monitoringRoutes } from "./modules/monitoring";
import { staffRoutes } from "./modules/staff";
import { usersRoutes } from "./modules/users";
import { rootRoute, signedInRoute } from "./root-route";

const homeRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/monitoring" });
  },
});

const routeTree = rootRoute.addChildren([
  ...authRoutes,
  signedInRoute.addChildren([homeRoute, ...cmsRoutes, ...flagsRoutes, ...usersRoutes, ...monitoringRoutes, ...staffRoutes]),
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
