import { createRoute, redirect, useNavigate } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { signedInRoute, useMe } from "@/root-route";
import { AnalyticsPage } from "./features/analytics/analytics.page";
import { CampaignAnalyticsPage } from "./features/campaign/campaign.page";
import { PostPage } from "./features/post/post.page";
import { type AnalyticsSearch, readSearch } from "./shared/analytics-search";

/**
 * The analytics pages (social-analytics.md, Routes). The tab, the period and the channel are in
 * the address, so a view can be shared and survives a reload. With `social_publishing` off, a
 * notice stands in each page's place.
 */
const analyticsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/analytics",
  validateSearch: (search: Record<string, unknown>): AnalyticsSearch => readSearch(search),
  beforeLoad: ({ context, params }) => {
    // A workspace the user cannot open sends them home.
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function AnalyticsRoute() {
    const { workspaceId } = analyticsRoute.useParams();
    const search = analyticsRoute.useSearch();
    const navigate = useNavigate();
    const me = useMe();
    const accountId = me.workspaces.find((w) => w.id === workspaceId)?.accountId;
    // The owner and admins ask for a refresh; the API checks again.
    const canManage = me.accounts.some((account) => account.id === accountId && account.role !== "member");
    return (
      <FlagClosed flag="social_publishing">
        <AnalyticsPage key={workspaceId} workspaceId={workspaceId} canManage={canManage} search={search} onSearch={(next) => void navigate({ to: "/w/$workspaceId/analytics", params: { workspaceId }, search: next, replace: true })} />
      </FlagClosed>
    );
  },
});

const postRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/analytics/posts/$channelPostId",
  beforeLoad: ({ context, params }) => {
    // A workspace the user cannot open sends them home.
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function AnalyticsPostRoute() {
    const { workspaceId, channelPostId } = postRoute.useParams();
    return (
      <FlagClosed flag="social_publishing">
        <PostPage key={channelPostId} workspaceId={workspaceId} channelPostId={channelPostId} />
      </FlagClosed>
    );
  },
});

const campaignRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/analytics/campaigns/$campaignId",
  beforeLoad: ({ context, params }) => {
    // A workspace the user cannot open sends them home.
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function AnalyticsCampaignRoute() {
    const { workspaceId, campaignId } = campaignRoute.useParams();
    return (
      <FlagClosed flag="social_publishing">
        <CampaignAnalyticsPage key={campaignId} workspaceId={workspaceId} campaignId={campaignId} />
      </FlagClosed>
    );
  },
});

export const analyticsRoutes = [analyticsRoute, postRoute, campaignRoute] as const;
