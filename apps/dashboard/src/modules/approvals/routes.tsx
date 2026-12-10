import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "@/root-route";
import { InboxPage } from "./features/inbox/inbox.page";

const inboxRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/approvals",
  component: InboxPage,
});

export const approvalsRoutes = [inboxRoute] as const;
