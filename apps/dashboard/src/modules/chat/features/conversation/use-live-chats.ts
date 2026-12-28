import { useQueryClient } from "@tanstack/react-query";
import { useRealtimeEvent } from "@/lib/realtime";
import { chatsKey, conversationQuery, conversationsKey } from "../../shared/chat-queries";

/**
 * Keeps the workspace's chats current while one is open (realtime.md): what someone else wrote, a
 * reply that began or ended in another place, a card that was answered. When the connection is
 * back, all of them, since something may have changed while it was away. No markup.
 */
export function useLiveChats(workspaceId: string): void {
  const client = useQueryClient();
  useRealtimeEvent("team-chat.changed", (data) => {
    const changed = data as { workspaceId?: unknown; conversationId?: unknown } | undefined;
    if (changed?.workspaceId !== workspaceId || typeof changed.conversationId !== "string") return;
    void client.invalidateQueries({ queryKey: chatsKey(workspaceId) });
    void client.invalidateQueries({ queryKey: conversationQuery(workspaceId, changed.conversationId).queryKey });
  });
  useRealtimeEvent("ready", () => {
    void client.invalidateQueries({ queryKey: chatsKey(workspaceId) });
    void client.invalidateQueries({ queryKey: conversationsKey(workspaceId) });
  });
}
