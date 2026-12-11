import { createRoute, createRouter, redirect } from "@tanstack/react-router";
import { queryClient, setOnSessionLost } from "./lib/api";
import { homeWorkspace, meQuery } from "./lib/session";
import { approvalsRoutes } from "./modules/approvals";
import { authRoutes } from "./modules/auth";
import { billingRoutes } from "./modules/billing";
import { settingsRoutes } from "./modules/settings";
import { teamRoutes } from "./modules/team";
import { workspaceRoutes } from "./modules/workspace";
import { rootRoute, signedInRoute } from "./root-route";

/** `/` opens the last workspace opened, else the first (sign-up-and-sign-in.md, Routes). */
const homeRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/",
  beforeLoad: ({ context }) => {
    const workspaceId = homeWorkspace(context.me);
    if (workspaceId) throw redirect({ to: "/w/$workspaceId", params: { workspaceId } });
    throw redirect({ to: "/settings/profile" });
  },
});

const routeTree = rootRoute.addChildren([
  ...authRoutes,
  signedInRoute.addChildren([homeRoute, ...workspaceRoutes, ...teamRoutes, ...approvalsRoutes, ...billingRoutes, ...settingsRoutes]),
]);

export const router = createRouter({ routeTree });

// A session that ends elsewhere (sign out everywhere, password reset) sends this tab to sign-in.
setOnSessionLost(() => {
  queryClient.removeQueries({ queryKey: meQuery.queryKey });
  void router.invalidate();
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
