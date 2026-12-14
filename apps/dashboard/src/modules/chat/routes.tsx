import { createRoute, redirect } from "@tanstack/react-router";
import { useFlag } from "@/lib/flags";
import { signedInRoute, useMe } from "@/root-route";
import { ChatPage } from "./features/conversation/chat.page";
import { ReplyFeedback } from "./features/reply-feedback/reply-feedback";

/**
 * The workspace chat (ai-and-chat.md, Routes). The open conversation is `?c=`, so starting one
 * keeps the page, and the reply streaming in it. A workspace the user cannot open sends them home.
 */
const chatRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/chat",
  validateSearch: (search: Record<string, unknown>): { c?: string } =>
    typeof search.c === "string" && search.c ? { c: search.c } : {},
  beforeLoad: ({ context, params }) => {
    const workspace = context.me.workspaces.find((w) => w.id === params.workspaceId);
    if (!workspace) throw redirect({ to: "/" });
    return { workspace };
  },
  component: function ChatRoute() {
    const { workspaceId } = chatRoute.useParams();
    const { c } = chatRoute.useSearch();
    const { workspace } = chatRoute.useRouteContext();
    const account = useMe().accounts.find((a) => a.id === workspace.accountId)!;
    // Rating and reporting replies (output-feedback.md), while the flag is on.
    const feedbackOpen = useFlag("ai_feedback");
    return (
      <ChatPage
        workspaceId={workspaceId}
        conversationId={c ?? null}
        account={account}
        replyActions={
          feedbackOpen
            ? (message, conversationId) => (
                <ReplyFeedback
                  workspaceId={workspaceId}
                  conversationId={conversationId}
                  message={message}
                />
              )
            : undefined
        }
      />
    );
  },
});

export const chatRoutes = [chatRoute] as const;
