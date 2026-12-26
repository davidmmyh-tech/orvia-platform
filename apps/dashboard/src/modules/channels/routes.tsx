import { Button } from "@orvistra/ui/ui/button";
import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { useFlag } from "@/lib/flags";
import { signedInRoute, useMe } from "@/root-route";
import { ChannelsPage } from "./features/channels/channels.page";
import { SocialMessagesPage } from "./features/social-messages/social-messages.page";
import { type Channel, isChannel } from "./shared/channels.service";

/**
 * The channels page (social-publishing.md, Routes): a workspace's connected social accounts. A
 * workspace the user cannot open sends them home. It stays reachable while publishing is off (the page says so), so an
 * account can still be disconnected. `?connecting=` names the channel whose sign-in the person just came back from.
 */
const channelsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/channels",
  validateSearch: (search: Record<string, unknown>): { connecting?: Channel } => (isChannel(search.connecting) ? { connecting: search.connecting } : {}),
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function ChannelsRoute() {
    const { workspaceId } = channelsRoute.useParams();
    const { connecting } = channelsRoute.useSearch();
    const navigate = useNavigate();
    const me = useMe();
    const accountId = me.workspaces.find((w) => w.id === workspaceId)?.accountId;
    // The owner and admins connect and disconnect; the API checks again.
    const canManage = me.accounts.some((account) => account.id === accountId && account.role !== "member");
    return (
      <ChannelsPage key={workspaceId} workspaceId={workspaceId} canManage={canManage} returning={connecting ?? null} onSettled={() => void navigate({ to: "/w/$workspaceId/channels", params: { workspaceId }, search: {}, replace: true })} />
    );
  },
});

/** The messages people send on social: coming, so the page only says so. Its way to the channels page goes with that page's place in the menu. */
const socialMessagesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/social-messages",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function SocialMessagesRoute() {
    const { workspaceId } = socialMessagesRoute.useParams();
    const channelsLink = (label: string) => (
      <Button asChild variant="outline">
        <Link to="/w/$workspaceId/channels" params={{ workspaceId }} search={{}}>
          {label}
        </Link>
      </Button>
    );
    return <FlagClosed flag="agents">{useFlag("social_publishing") ? <SocialMessagesPage channelsLink={channelsLink} /> : <SocialMessagesPage />}</FlagClosed>;
  },
});

export const channelsRoutes = [channelsRoute, socialMessagesRoute] as const;
