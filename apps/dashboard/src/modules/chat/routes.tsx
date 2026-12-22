/** The chat with your Team lead, at `/w/$workspaceId/chat` (ai-and-chat.md, Chats). The open chat is in the address (`?c=`). */
import { createRoute, redirect } from "@tanstack/react-router";
import { RateOutput } from "@/lib/feedback/rate-output";
import { signedInRoute, useMe } from "@/root-route";
import { ChatsPage } from "./features/conversation/chats.page";

const UUID = /^[0-9a-f-]{36}$/i;

/** A workspace the user cannot open sends them home. */
const chatRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/chat",
  validateSearch: (search: Record<string, unknown>): { c?: string } => (typeof search.c === "string" && UUID.test(search.c) ? { c: search.c } : {}),
  beforeLoad: ({ context, params }) => {
    const workspace = context.me.workspaces.find((w) => w.id === params.workspaceId);
    if (!workspace) throw redirect({ to: "/" });
    return { workspace };
  },
  component: function ChatRoute() {
    const { workspaceId } = chatRoute.useParams();
    const { c } = chatRoute.useSearch();
    const { workspace } = chatRoute.useRouteContext();
    const navigate = chatRoute.useNavigate();
    const account = useMe().accounts.find((a) => a.id === workspace.accountId)!;
    return (
      <ChatsPage
        // Another workspace's chats share nothing with these.
        key={workspaceId}
        workspaceId={workspaceId}
        account={account}
        open={c ?? null}
        // The chat just started replaces the new one in the history: Back leaves the chat, it does not empty it.
        onOpen={(id, started) => void navigate({ search: id ? { c: id } : {}, replace: started === true })}
        replyActions={(message) => <RateOutput workspaceId={workspaceId} kind="chat_reply" outputId={message.id} given={message.feedback ?? null} className="mt-1" />}
      />
    );
  },
});

export const chatRoutes = [chatRoute] as const;
