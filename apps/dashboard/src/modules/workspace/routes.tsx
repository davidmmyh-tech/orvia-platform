import { Button } from "@orvistra/ui/ui/button";
import { createRoute, Link, redirect } from "@tanstack/react-router";
import { Megaphone, MessagesSquare } from "lucide-react";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import { useNavContext } from "@/lib/nav/use-nav-context";
import { homeWorkspace } from "@/lib/session";
import { SocialWeek } from "@/modules/analytics";
import { BriefPrompt } from "@/modules/brief";
import { ComingUp } from "@/modules/calendar";
import { StoreWeek, useDraftsWaiting } from "@/modules/catalog";
import { StoreStatus, useSiteWaiting } from "@/modules/site";
import { NeedsYou, TeamNow, type WaitingRow } from "@/modules/team";
import { signedInRoute, useMe } from "@/root-route";
import { NoWorkspacePage } from "./features/no-workspace/no-workspace.page";
import { ComingSoon } from "./features/workspace-home/coming-soon";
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
 * The workspace's Dashboard: its summary, which was its home until the chat became it (decided
 * 2026-12-23, onboarding.md). A workspace the user cannot open sends them home.
 */
const dashboardRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/dashboard",
  beforeLoad: ({ context, params }) => {
    const workspace = context.me.workspaces.find((w) => w.id === params.workspaceId);
    if (!workspace) throw redirect({ to: "/" });
    return { workspace };
  },
  component: function DashboardRoute() {
    const { workspace } = dashboardRoute.useRouteContext();
    const me = useMe();
    const { t } = useT();
    const workspaceId = workspace.id;
    // Each part goes with its feature's flag, as its page does in the side menu (workspace-pages.ts).
    const briefOpen = useFlag("workspace_brief");
    const teamOpen = useFlag("agents");
    const publishingOpen = useFlag("social_publishing");
    const sitesOpen = useFlag("sites");
    // Everything that waits for the person, not only the team's tasks: each count is its own module's, from what its API answers.
    const role = me.accounts.find((account) => account.id === workspace.accountId)?.role;
    const nav = useNavContext(role);
    const drafts = useDraftsWaiting(workspaceId, teamOpen && sitesOpen);
    const site = useSiteWaiting(workspaceId, teamOpen && sitesOpen, role === "owner" || role === "admin");
    const waiting: WaitingRow[] = [
      { id: "products", role: "store", text: t("home.waiting.products"), count: drafts, to: "/w/$workspaceId/products" },
      { id: "proposal", role: "web", text: t("home.waiting.proposal"), count: site.proposal, to: "/w/$workspaceId/website/editor" },
      { id: "pages", role: "web", text: t("home.waiting.pages"), count: site.pages, to: "/w/$workspaceId/website/pages" },
    ];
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
                <Link to="/w/$workspaceId" params={{ workspaceId }}>
                  <MessagesSquare aria-hidden />
                  {t("home.action.chat")}
                </Link>
              </Button>
            </>
          ),
          // While the workspace is not prepared, its home says where to do it (workspace-brief.md).
          prompt: briefOpen ? <BriefPrompt workspaceId={workspaceId} /> : undefined,
          needsYou: teamOpen ? <NeedsYou workspaceId={workspaceId} others={waiting} /> : undefined,
          team: teamOpen ? <TeamNow workspaceId={workspaceId} /> : undefined,
          store: sitesOpen ? <StoreWeek workspaceId={workspaceId} status={<StoreStatus workspaceId={workspaceId} />} /> : undefined,
          social: teamOpen && publishingOpen ? <SocialWeek workspaceId={workspaceId} /> : undefined,
          comingUp: teamOpen ? <ComingUp workspaceId={workspaceId} /> : undefined,
          comingSoon: <ComingSoon workspaceId={workspaceId} nav={nav} />,
        }}
      />
    );
  },
});

export const workspaceRoutes = [homeRoute, dashboardRoute] as const;
