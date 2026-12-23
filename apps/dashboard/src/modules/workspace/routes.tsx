import { Button } from "@orvistra/ui/ui/button";
import { createRoute, Link, redirect } from "@tanstack/react-router";
import { Megaphone, MessagesSquare } from "lucide-react";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import { homeWorkspace, rememberWorkspace } from "@/lib/session";
import { SocialWeek } from "@/modules/analytics";
import { BriefPrompt } from "@/modules/brief";
import { ComingUp } from "@/modules/calendar";
import { StoreWeek } from "@/modules/catalog";
import { StoreStatus } from "@/modules/site";
import { NeedsYou, TeamNow } from "@/modules/team";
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
    const me = useMe();
    const { t } = useT();
    const workspaceId = workspace.id;
    // Each part goes with its feature's flag, as its page does in the side menu (workspace-pages.ts).
    const briefOpen = useFlag("workspace_brief");
    const teamOpen = useFlag("agents");
    const publishingOpen = useFlag("social_publishing");
    const sitesOpen = useFlag("sites");
    return (
      <WorkspaceHomePage
        key={workspaceId}
        name={workspace.name}
        userName={me.user.name}
        parts={{
          actions: (
            <>
              <Button asChild variant="outline">
                <Link to="/w/$workspaceId/campaigns" params={{ workspaceId }}>
                  <Megaphone aria-hidden />
                  {t("home.action.campaigns")}
                </Link>
              </Button>
              <Button asChild>
                <Link to="/w/$workspaceId/chat" params={{ workspaceId }}>
                  <MessagesSquare aria-hidden />
                  {t("home.action.chat")}
                </Link>
              </Button>
            </>
          ),
          // While the workspace is not prepared, its home says where to do it (workspace-brief.md).
          prompt: briefOpen ? <BriefPrompt workspaceId={workspaceId} /> : undefined,
          needsYou: teamOpen ? <NeedsYou workspaceId={workspaceId} /> : undefined,
          team: teamOpen ? <TeamNow workspaceId={workspaceId} /> : undefined,
          store: sitesOpen ? <StoreWeek workspaceId={workspaceId} status={<StoreStatus workspaceId={workspaceId} />} /> : undefined,
          social: teamOpen && publishingOpen ? <SocialWeek workspaceId={workspaceId} /> : undefined,
          comingUp: teamOpen ? <ComingUp workspaceId={workspaceId} /> : undefined,
        }}
      />
    );
  },
});

export const workspaceRoutes = [homeRoute, workspaceRoute] as const;
