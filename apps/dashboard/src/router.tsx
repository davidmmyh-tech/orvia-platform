import { createRouter } from "@tanstack/react-router";
import { queryClient, setOnSessionLost } from "./lib/api";
import { meQuery } from "./lib/session";
import { accountRoutes } from "./modules/account";
import { approvalsRoutes } from "./modules/approvals";
import { authRoutes } from "./modules/auth";
import { billingRoutes } from "./modules/billing";
import { settingsRoutes } from "./modules/settings";
import { teamRoutes } from "./modules/team";
import { workspaceRoutes } from "./modules/workspace";
import { rootRoute, signedInRoute } from "./root-route";

const routeTree = rootRoute.addChildren([
  ...authRoutes,
  signedInRoute.addChildren([...workspaceRoutes, ...accountRoutes, ...teamRoutes, ...approvalsRoutes, ...billingRoutes, ...settingsRoutes]),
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
