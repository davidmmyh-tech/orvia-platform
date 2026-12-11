import { createRoute } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { InboxPage } from "./features/inbox/inbox.page";

const inboxRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/approvals",
  component: InboxPage,
});

export const approvalsRoutes = [inboxRoute] as const;
