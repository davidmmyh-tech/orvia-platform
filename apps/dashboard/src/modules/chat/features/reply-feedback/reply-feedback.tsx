import { useQueryClient } from "@tanstack/react-query";
import { RateOutput } from "@/lib/feedback/rate-output";
import { conversationQuery } from "../../shared/chat-queries";
import type { ChatMessage } from "../../shared/chat.service";

/**
 * Under a reply: the shared rating (output-feedback.md), with the rating the conversation already
 * holds; a saved one is written into the loaded conversation so it shows at once.
 */
export function ReplyFeedback({ workspaceId, conversationId, message }: { workspaceId: string; conversationId: string; message: ChatMessage }) {
  const queryClient = useQueryClient();
  return (
    <RateOutput
      workspaceId={workspaceId}
      kind="chat_reply"
      outputId={message.id}
      given={message.feedback ?? null}
      className="mt-1"
      onSaved={(feedback) =>
        queryClient.setQueryData(conversationQuery(workspaceId, conversationId).queryKey, (old) =>
          old ? { ...old, messages: old.messages.map((m) => (m.id === message.id ? { ...m, feedback } : m)) } : old,
        )
      }
    />
  );
}
