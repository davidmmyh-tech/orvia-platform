import { createRoute, redirect } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { signedInRoute } from "@/root-route";
import { PreparePage } from "./features/prepare/brief.page";

/**
 * Prepare your workspace (workspace-brief.md, Routes). A workspace the user cannot open sends
 * them home. With `workspace_brief` off, the page says so in place of the brief.
 */
const briefRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/brief",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function BriefRoute() {
    const { workspaceId } = briefRoute.useParams();
    return (
      <FlagClosed flag="workspace_brief">
        {/* A new page for another workspace: nothing open or drafted carries over. */}
        <PreparePage key={workspaceId} workspaceId={workspaceId} />
      </FlagClosed>
    );
  },
});

export const briefRoutes = [briefRoute] as const;
