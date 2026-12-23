import { optimisticUpdate } from "@orvistra/api-client/query";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { messagesQuery, unreadQuery } from "../../shared/inbox-queries";
import { type MessageKind, type MessagesShown, setMessageStatus, type StoreMessage } from "../../shared/inbox.service";
import { withStatus } from "../../shared/message-rules";

type Change = { messageId: string; status: StoreMessage["status"] };

/**
 * The messages page's data: open or done ones, of a kind or all, and marking one read, done or
 * open again. A change shows at once and is put back if the API refuses; the refusal is kept with
 * the message it was about, since a message marked done has left the list meanwhile. No markup.
 */
export function useMessages(workspaceId: string) {
  const client = useQueryClient();
  const [shown, setShown] = useState<MessagesShown>("open");
  const [kind, setKind] = useState<MessageKind | undefined>(undefined);
  const query = messagesQuery(workspaceId, { status: shown, kind });
  const messages = useInfiniteQuery({ ...query, placeholderData: (previous) => previous });
  const [failed, setFailed] = useState<{ messageId: string; error: unknown } | null>(null);

  const optimistic = optimisticUpdate<NonNullable<typeof messages.data>, Change>({ queryKey: query.queryKey, apply: (list, change) => withStatus(list, change, shown) });
  const change = useMutation({
    mutationFn: ({ messageId, status }: Change) => setMessageStatus(workspaceId, messageId, status),
    ...optimistic,
    onError: (error, variables, snapshot, context) => {
      optimistic.onError(error, variables, snapshot, context);
      setFailed({ messageId: variables.messageId, error });
    },
    onSuccess: async (_saved, variables) => {
      setFailed((now) => (now?.messageId === variables.messageId ? null : now));
      // The count beside the side menu's link, and the other list the message may have moved to.
      await client.invalidateQueries({ queryKey: unreadQuery(workspaceId).queryKey });
      await client.invalidateQueries({ queryKey: messagesQuery(workspaceId, { status: shown === "open" ? "done" : "open", kind }).queryKey });
    },
  });

  const show = (next: MessagesShown) => {
    setShown(next);
    setFailed(null);
  };

  return {
    messages,
    items: messages.data?.pages.flatMap((page) => page.items) ?? [],
    shown,
    show,
    kind,
    setKind,
    setStatus: (messageId: string, status: StoreMessage["status"]) => change.mutate({ messageId, status }),
    failed,
  };
}
