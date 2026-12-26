/**
 * The cache key of what waits for the person in a workspace (ai-and-chat.md, What's waiting for
 * me). The chat reads it; a module that answers one of its things says so here, and it is read again.
 */
export const waitingKey = (workspaceId: string) => ["workspaces", workspaceId, "waiting"] as const;
