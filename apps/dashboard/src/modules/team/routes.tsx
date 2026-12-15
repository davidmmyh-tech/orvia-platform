import { createRoute, redirect } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { signedInRoute } from "@/root-route";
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

export const teamRoutes = [teamRoute] as const;
