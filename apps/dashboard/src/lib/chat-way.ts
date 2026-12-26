import { useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback } from "react";

/**
 * The way from a "ready for your review" notice to the card in the chat that asked for the work
 * (ai-and-chat.md, Reviewing in the chat; plan-and-tasks.md, Notices). Every chat of a workspace
 * is open to everyone in it, so one the API names can be opened.
 */

/** The one chat all of these were asked in; null when one was not asked in a chat, or in another. */
export function chatOfAll(work: ReadonlyArray<{ chatId: string | null }>): string | null {
  const chat = work[0]?.chatId ?? null;
  return chat !== null && work.every((each) => each.chatId === chat) ? chat : null;
}

export function useChatWay(workspaceId: string) {
  const router = useRouter();
  const navigate = useNavigate();
  return {
    /** Whether the person is looking at this chat now: its card shows the draft, and a notice would only repeat it. */
    looking: useCallback(
      (chatId: string) => {
        const { pathname, search } = router.state.location;
        return document.visibilityState === "visible" && pathname.replace(/\/$/, "") === `/w/${workspaceId}` && (search as { c?: string }).c === chatId;
      },
      [router, workspaceId],
    ),
    /** Opens the chat at that piece of work's card. */
    open: useCallback((chatId: string, work: string) => void navigate({ to: "/w/$workspaceId", params: { workspaceId }, search: { c: chatId, work } }), [navigate, workspaceId]),
  };
}
