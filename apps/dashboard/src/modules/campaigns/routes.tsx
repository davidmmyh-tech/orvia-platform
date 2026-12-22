import { createRoute, redirect } from "@tanstack/react-router";
import { useFlag } from "@/lib/flags";
import { signedInRoute, useMe } from "@/root-route";
import { CampaignPage } from "./features/campaign/campaign.page";
import { CampaignsPage } from "./features/campaign-list/campaigns.page";

/**
 * Campaigns (ai-and-chat.md, Routes): a workspace's list, and one campaign with its chat. A
 * workspace the user cannot open sends them home.
 */
const campaignsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/campaigns",
  beforeLoad: ({ context, params }) => {
    const workspace = context.me.workspaces.find((w) => w.id === params.workspaceId);
    if (!workspace) throw redirect({ to: "/" });
    return { workspace };
  },
  component: function CampaignsRoute() {
    const { workspaceId } = campaignsRoute.useParams();
    const { workspace } = campaignsRoute.useRouteContext();
    const account = useMe().accounts.find((a) => a.id === workspace.accountId)!;
    return <CampaignsPage workspaceId={workspaceId} account={account} />;
  },
});

const campaignRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/campaigns/$campaignId",
  beforeLoad: ({ context, params }) => {
    const workspace = context.me.workspaces.find((w) => w.id === params.workspaceId);
    if (!workspace) throw redirect({ to: "/" });
    return { workspace };
  },
  component: function CampaignRoute() {
    const { workspaceId, campaignId } = campaignRoute.useParams();
    const planOpen = useFlag("agents");
    // A campaign's page keeps nothing of the one before it.
    return <CampaignPage key={campaignId} workspaceId={workspaceId} campaignId={campaignId} planOpen={planOpen} />;
  },
});

export const campaignsRoutes = [campaignsRoute, campaignRoute] as const;
