import { PageLoader } from "@orvistra/ui/app/loader";
import { createRoute, createRouter, redirect } from "@tanstack/react-router";
import { aiRoutes } from "./modules/ai";
import { authRoutes } from "./modules/auth";
import { billingRoutes } from "./modules/billing";
import { cmsRoutes } from "./modules/cms";
import { designsRoutes } from "./modules/designs";
import { flagsRoutes } from "./modules/flags";
import { monitoringRoutes } from "./modules/monitoring";
import { staffRoutes } from "./modules/staff";
import { packagesRoutes } from "./modules/packages";
import { retentionRoutes } from "./modules/retention";
import { sitesRoutes } from "./modules/sites";
import { supportRoutes } from "./modules/support";
import { storageRoutes } from "./modules/storage";
import { usersRoutes } from "./modules/users";
import { rootRoute, signedInRoute } from "./root-route";

const homeRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/",
  /** Admins land on monitoring, editors on the content they work on. */
  beforeLoad: ({ context }) => {
    throw redirect({ to: context.staff.role === "admin" ? "/monitoring" : "/cms" });
  },
});

const routeTree = rootRoute.addChildren([
  ...authRoutes,
  signedInRoute.addChildren([
    homeRoute,
    ...cmsRoutes,
    ...flagsRoutes,
    ...usersRoutes,
    ...packagesRoutes,
    ...aiRoutes,
    ...billingRoutes,
    ...monitoringRoutes,
    ...staffRoutes,
    ...retentionRoutes,
    ...sitesRoutes,
    ...designsRoutes,
    ...supportRoutes,
    ...storageRoutes,
  ]),
]);

/** A route still checking (the session, first): the Orvistra loader, after a second, so fast loads show nothing. */
export const router = createRouter({
  routeTree,
  defaultPendingComponent: () => <PageLoader className="min-h-dvh" />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
