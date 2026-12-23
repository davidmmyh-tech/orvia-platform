/** The dashboard's messages and chats pages, under `/w/$workspaceId/messages` (sites/messages.md, Routes). */
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { createRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { FlagClosed } from "@/lib/flag-gate";
import { useT } from "@/lib/i18n";
import { unreadQuery } from "./shared/inbox-queries";
import { formatCount } from "./shared/message-rules";
import { signedInRoute, useMe } from "@/root-route";
import { ChatSettingsDialog } from "./features/chat-settings/chat-settings.dialog";
import { ChatsPage } from "./features/chats/chats.page";
import { MessagesPage } from "./features/messages/messages.page";

/** A workspace the user cannot open sends them home. */
const canOpen = ({ context, params }: { context: { me: { workspaces: Array<{ id: string }> } }; params: { workspaceId: string } }) => {
  if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
};

/** The workspace's name, and whether the person may change its store's chat settings (its account's owner or an admin). */
function useWorkspace(workspaceId: string) {
  const me = useMe();
  const workspace = me.workspaces.find((w) => w.id === workspaceId);
  const role = me.accounts.find((a) => a.id === workspace?.accountId)?.role;
  return { name: workspace?.name ?? "", canManage: role === "owner" || role === "admin" };
}

/** Messages or chats: two pages of one inbox, as tabs that are links. */
function InboxTabs({ workspaceId, current }: { workspaceId: string; current: "messages" | "chats" }) {
  const { t, locale } = useT();
  const unread = useQuery(unreadQuery(workspaceId)).data;
  const counts = { messages: unread ? unread.unread - unread.chats : 0, chats: unread?.chats ?? 0 };
  const tab = (to: "/w/$workspaceId/messages" | "/w/$workspaceId/messages/chats", key: "messages" | "chats") => (
    <Link
      to={to}
      params={{ workspaceId }}
      aria-current={current === key ? "page" : undefined}
      className="inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm"
    >
      {t(`inbox.tabs.${key}`)}
      {counts[key] > 0 && (
        <span className="ms-2 rounded-full bg-primary px-1.5 text-[11px] leading-5 font-semibold tabular-nums text-primary-foreground" aria-label={t("inbox.nav.badge", { count: formatCount(counts[key], locale) })}>
          {formatCount(counts[key], locale)}
        </span>
      )}
    </Link>
  );
  return (
    <nav aria-label={t("inbox.tabs.label")} className="inline-flex gap-1 rounded-xl bg-subtle p-1">
      {tab("/w/$workspaceId/messages", "messages")}
      {tab("/w/$workspaceId/messages/chats", "chats")}
    </nav>
  );
}

const websiteLink = (workspaceId: string) => (label: string) => (
  <Button asChild variant="outline" size="sm">
    <Link to="/w/$workspaceId/website" params={{ workspaceId }}>
      {label}
    </Link>
  </Button>
);

const messagesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/messages",
  beforeLoad: canOpen,
  component: function MessagesRoute() {
    const { workspaceId } = messagesRoute.useParams();
    const workspace = useWorkspace(workspaceId);
    return (
      <FlagClosed flag="store_messages">
        <MessagesPage key={workspaceId} workspaceId={workspaceId} workspaceName={workspace.name} tabs={<InboxTabs workspaceId={workspaceId} current="messages" />} websiteLink={websiteLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

const chatsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/messages/chats",
  beforeLoad: canOpen,
  // The open chat is in the address, so it survives a reload and can be shared within the workspace.
  validateSearch: (search: Record<string, unknown>): { chat?: string } => (typeof search.chat === "string" && search.chat ? { chat: search.chat } : {}),
  component: function ChatsRoute() {
    const { workspaceId } = chatsRoute.useParams();
    const { chat } = chatsRoute.useSearch();
    const workspace = useWorkspace(workspaceId);
    return (
      <FlagClosed flag="store_messages">
        <ChatsPage
          key={workspaceId}
          workspaceId={workspaceId}
          workspaceName={workspace.name}
          chatId={chat}
          settings={<ChatSettingsDialog workspaceId={workspaceId} canManage={workspace.canManage} />}
          tabs={<InboxTabs workspaceId={workspaceId} current="chats" />}
          chatLink={(item, children, className) => (
            <Link to="/w/$workspaceId/messages/chats" params={{ workspaceId }} search={{ chat: item.id }} aria-current={item.id === chat ? "true" : undefined} className={className}>
              {children}
            </Link>
          )}
          backLink={(label) => (
            <Button asChild variant="ghost" size="sm">
              <Link to="/w/$workspaceId/messages/chats" params={{ workspaceId }} search={{}}>
                <ArrowLeft aria-hidden className="rtl:rotate-180" />
                {label}
              </Link>
            </Button>
          )}
          websiteLink={websiteLink(workspaceId)}
        />
      </FlagClosed>
    );
  },
});

export const inboxRoutes = [messagesRoute, chatsRoute] as const;
