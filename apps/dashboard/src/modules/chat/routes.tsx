/**
 * The Team chat: the workspace's home, at `/w/$workspaceId` (decided 2026-12-23,
 * onboarding.md; ai-and-chat.md, Chats). The open chat is in the address (`?c=`), or the goal a new
 * campaign starts from (`?goal=`, from the campaigns page: the chat is the one way to a plan). The old address,
 * `/w/$workspaceId/chat`, leads here with its chat.
 */
import { createRoute, redirect } from "@tanstack/react-router";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import { rememberWorkspace } from "@/lib/session";

import { signedInRoute, useMe } from "@/root-route";
import { ChatsPage } from "./features/conversation/chats.page";
import { SkillsButton } from "./features/conversation/skills-button";
import { ReplyFeedback } from "./features/reply-feedback/reply-feedback";
import { WaitingButton } from "./features/waiting/waiting-button";

const UUID = /^[0-9a-f-]{36}$/i;
/** `c`: the open chat. `goal`: a new campaign's goal, written on the campaigns page, which a new chat's composer opens with (only words to send: the API checks the message like any other). `work`: the piece of work in that chat whose card a notice leads to. */
const chatSearch = (search: Record<string, unknown>): { c?: string; goal?: string; work?: string } => ({
  ...(typeof search.c === "string" && UUID.test(search.c) ? { c: search.c } : {}),
  ...(typeof search.goal === "string" && search.goal.trim() ? { goal: search.goal.trim() } : {}),
  ...(typeof search.work === "string" && UUID.test(search.work) ? { work: search.work } : {}),
});

/**
 * The current workspace lives in the path, so switching is navigation (customer-accounts/README.md).
 * A workspace the user cannot open sends them home; the API refuses it anyway.
 */
const chatRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId",
  validateSearch: chatSearch,
  beforeLoad: ({ context, params }) => {
    const workspace = context.me.workspaces.find((w) => w.id === params.workspaceId);
    if (!workspace) throw redirect({ to: "/" });
    rememberWorkspace(workspace.id);
    return { workspace };
  },
  component: function ChatRoute() {
    const { workspaceId } = chatRoute.useParams();
    const { c, goal, work } = chatRoute.useSearch();
    const { t } = useT();
    const { workspace } = chatRoute.useRouteContext();
    const navigate = chatRoute.useNavigate();
    const account = useMe().accounts.find((a) => a.id === workspace.accountId)!;
    const teamOpen = useFlag("agents");
    return (
      <ChatsPage
        // Another workspace's chats share nothing with these.
        key={workspaceId}
        workspaceId={workspaceId}
        account={account}
        open={c ?? null}
        // The chat just started replaces the new one in the history: Back leaves the chat, it does not empty it.
        onOpen={(id, started) => void navigate({ search: id ? { c: id } : {}, replace: started === true })}
        // The rating writes itself into the loaded chat, so the pressed button follows.
        replyActions={(message, conversationId) => <ReplyFeedback workspaceId={workspaceId} conversationId={conversationId} message={message} />}
        // What waits for the person in the whole workspace, one click from the message box.
        aboveComposer={teamOpen ? <WaitingButton workspaceId={workspaceId} /> : undefined}
        // The workspace's own skills, one click from the chat that follows them.
        tools={teamOpen ? <SkillsButton workspaceId={workspaceId} /> : undefined}
        // A notice led to this card: shown once, then out of the address.
        work={work ?? null}
        onWorkShown={() => void navigate({ search: (now) => ({ ...now, work: undefined }), replace: true })}
        // "New campaign" leads here with its goal: the composer opens with it, and the person sends it.
        starter={goal ? t("chat.starter.goal", { goal }) : undefined}
      />
    );
  },
});

/** Links and bookmarks made before the chat was the home. */
const oldChatRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/chat",
  validateSearch: chatSearch,
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: "/w/$workspaceId", params, search, replace: true });
  },
});

export const chatRoutes = [chatRoute, oldChatRoute] as const;
