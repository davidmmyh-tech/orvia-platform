import { createRoute, redirect } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { signedInRoute, useMe } from "@/root-route";
import { CalendarPage } from "./features/calendar/calendar.page";

/**
 * The calendar (posts-and-calendar.md, Routes): a workspace's posts by day. A workspace the user
 * cannot open sends them home. With `agents` off, the page says so in place of the calendar.
 */
const calendarRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/calendar",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function CalendarRoute() {
    const { workspaceId } = calendarRoute.useParams();
    const me = useMe();
    const account = me.accounts.find((a) => a.id === me.workspaces.find((w) => w.id === workspaceId)?.accountId);
    return (
      <FlagClosed flag="agents">
        <CalendarPage key={workspaceId} workspaceId={workspaceId} account={account} />
      </FlagClosed>
    );
  },
});

export const calendarRoutes = [calendarRoute] as const;
