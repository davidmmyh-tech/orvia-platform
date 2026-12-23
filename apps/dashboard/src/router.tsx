import { PageLoader } from "@orvistra/ui/app/loader";
import { createRouter } from "@tanstack/react-router";
import { queryClient, setOnSessionLost } from "./lib/api";
import { meQuery } from "./lib/session";
import { accountRoutes } from "./modules/account";
import { analyticsRoutes } from "./modules/analytics";
import { authRoutes } from "./modules/auth";
import { billingRoutes } from "./modules/billing";
import { brandRoutes } from "./modules/brand";
import { catalogRoutes } from "./modules/catalog";
import { inboxRoutes } from "./modules/inbox";
import { supportRoutes } from "./modules/support";
import { siteRoutes } from "./modules/site";
import { briefRoutes } from "./modules/brief";
import { campaignsRoutes } from "./modules/campaigns";
import { chatRoutes } from "./modules/chat";
import { onboardingRoutes } from "./modules/onboarding";
import { settingsRoutes } from "./modules/settings";
import { calendarRoutes } from "./modules/calendar";
import { channelsRoutes } from "./modules/channels";
import { teamRoutes } from "./modules/team";
import { workspaceRoutes } from "./modules/workspace";
import { rootRoute, signedInRoute } from "./root-route";

const routeTree = rootRoute.addChildren([
  ...authRoutes,
  signedInRoute.addChildren([
    ...workspaceRoutes,
    ...accountRoutes,
    ...teamRoutes,
    ...calendarRoutes,
    ...channelsRoutes,
    ...analyticsRoutes,
    ...chatRoutes,
    ...onboardingRoutes,
    ...campaignsRoutes,
    ...briefRoutes,
    ...brandRoutes,
    ...siteRoutes,
    ...catalogRoutes,
    ...inboxRoutes,
    ...supportRoutes,
    ...billingRoutes,
    ...settingsRoutes,
  ]),
]);

/**
 * A route still checking (the session when the app opens, first): the Orvistra loader over the whole
 * screen, after a second, so fast loads show nothing. The same as the admin.
 */
export const router = createRouter({
  routeTree,
  defaultPendingComponent: () => <PageLoader className="min-h-dvh" />,
});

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
