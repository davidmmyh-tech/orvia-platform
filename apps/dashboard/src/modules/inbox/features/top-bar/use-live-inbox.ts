import { useQueryClient } from "@tanstack/react-query";
import { useRealtimeEvent } from "@/lib/realtime";
import { messagesKey, myInboxQuery } from "../../shared/inbox-queries";

/**
 * Keeps every messages count and list on screen current (realtime.md): a workspace's when the
 * live connection says its messages changed, and all of them when the connection is back, since
 * something may have changed while it was away. No markup.
 */
export function useLiveInbox(): void {
  const client = useQueryClient();
  useRealtimeEvent("inbox.changed", (data) => {
    const workspaceId = (data as { workspaceId?: unknown } | undefined)?.workspaceId;
    void client.invalidateQueries({ queryKey: myInboxQuery.queryKey });
    if (typeof workspaceId === "string") void client.invalidateQueries({ queryKey: messagesKey(workspaceId) });
  });
  useRealtimeEvent("ready", () => {
    void client.invalidateQueries({ queryKey: myInboxQuery.queryKey });
    void client.invalidateQueries({ predicate: (query) => query.queryKey[0] === "workspaces" && query.queryKey[2] === "messages" });
  });
}
