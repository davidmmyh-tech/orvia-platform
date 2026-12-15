import { createRoute, redirect } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { signedInRoute } from "@/root-route";
import { PlanPage } from "./features/plan/plan.page";
import { TeamPage } from "./features/roster/team.page";

/**
 * Your team (team-roles.md, Routes). A workspace the user cannot open sends them home. With
 * `agents` off, the page says so in place of the team.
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
      <FlagClosed flag="agents">
        <TeamPage key={workspaceId} workspaceId={workspaceId} />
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

export const teamRoutes = [teamRoute, planRoute] as const;
