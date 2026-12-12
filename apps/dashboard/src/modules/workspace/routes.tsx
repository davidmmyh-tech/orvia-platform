import { createRoute, redirect } from "@tanstack/react-router";
import { homeWorkspace, rememberWorkspace } from "@/lib/session";
import { signedInRoute, useMe } from "@/root-route";
import { NoWorkspacePage } from "./features/no-workspace/no-workspace.page";
import { WorkspaceHomePage } from "./features/workspace-home/workspace-home.page";

/** `/` opens the last workspace opened, else the first; with none, says so (sign-up-and-sign-in.md, Routes). */
const homeRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/",
  beforeLoad: ({ context }) => {
    const workspaceId = homeWorkspace(context.me);
    if (workspaceId) throw redirect({ to: "/w/$workspaceId", params: { workspaceId } });
  },
  component: function HomeRoute() {
    return <NoWorkspacePage me={useMe()} />;
  },
});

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

export const workspaceRoutes = [homeRoute, workspaceRoute] as const;
