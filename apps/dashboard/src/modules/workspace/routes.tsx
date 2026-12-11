import { createRoute, redirect } from "@tanstack/react-router";
import { rememberWorkspace } from "@/lib/session";
import { signedInRoute } from "@/root-route";
import { WorkspaceHomePage } from "./features/workspace-home/workspace-home.page";

/**
 * The current workspace lives in the path, so switching is navigation (customer-accounts/README.md).
 * A workspace the user cannot open sends them home; the API refuses it anyway.
 */
const workspaceRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId",
  beforeLoad: ({ context, params }) => {
    const workspace = context.me.workspaces.find((w) => w.id === params.workspaceId);
    if (!workspace) throw redirect({ to: "/" });
    rememberWorkspace(workspace.id);
    return { workspace };
  },
  component: function WorkspaceRoute() {
    const { workspace } = workspaceRoute.useRouteContext();
    return <WorkspaceHomePage name={workspace.name} />;
  },
});

export const workspaceRoutes = [workspaceRoute] as const;
