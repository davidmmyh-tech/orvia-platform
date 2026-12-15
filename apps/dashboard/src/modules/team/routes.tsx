import { createRoute, redirect } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { signedInRoute } from "@/root-route";
import { RoleHistoryPage } from "./features/history/role-history.page";
import { PlanPage } from "./features/plan/plan.page";
import { RoomPage } from "./features/room/room.page";

/**
 * Your team (team-roles.md, Routes): the team room, edge to edge in the shell. A workspace the
 * user cannot open sends them home. With `agents` off, the page says so in place of the room.
 */
const teamRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/team",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function TeamRoute() {
    const { workspaceId } = teamRoute.useParams();
    return (
      // The shell gives an edge-to-edge page no padding: the notice brings its own.
      <div className="flex min-h-0 flex-1 flex-col [&>[role=alert]]:mx-6 [&>[role=alert]]:mt-7 lg:[&>[role=alert]]:mx-8">
        <FlagClosed flag="agents">
          <RoomPage key={workspaceId} workspaceId={workspaceId} />
        </FlagClosed>
      </div>
    );
  },
});

/** One role's work history (team-roles.md, Routes): every task it was given, behind the same flag. */
const historyRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/team/$roleId/work",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function HistoryRoute() {
    const { workspaceId, roleId } = historyRoute.useParams();
    return (
      <FlagClosed flag="agents">
        <RoleHistoryPage key={`${workspaceId}:${roleId}`} workspaceId={workspaceId} roleId={roleId} />
      </FlagClosed>
    );
  },
});

/** A campaign's plan (plan-and-tasks.md, Routes), behind the same flag. */
const planRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/campaigns/$campaignId/plan",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function PlanRoute() {
    const { workspaceId, campaignId } = planRoute.useParams();
    return (
      <FlagClosed flag="agents">
        <PlanPage key={campaignId} workspaceId={workspaceId} campaignId={campaignId} />
      </FlagClosed>
    );
  },
});

export const teamRoutes = [teamRoute, historyRoute, planRoute] as const;
