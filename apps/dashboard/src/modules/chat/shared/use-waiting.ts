import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { draftsQuery } from "@/modules/catalog";
import { taskListQuery } from "@/modules/team";
import { waitingQuery } from "./chat-queries";

/**
 * What waits for the person in the whole workspace (ai-and-chat.md, What's waiting for me). It is
 * not read on a pace of its own: the shell reads the team's tasks and the Store manager's drafts
 * again as they move, and when either changes this is read once more. No markup.
 */
export function useWaiting(workspaceId: string) {
  const waiting = useQuery(waitingQuery(workspaceId));
  // Only what the shell has read: nothing is asked from here.
  const tasks = useQuery({ ...taskListQuery(workspaceId, {}), enabled: false }).data;
  const drafts = useQuery({ ...draftsQuery(workspaceId), enabled: false }).data;
  const seen = useRef({ tasks, drafts });
  const { refetch } = waiting;
  useEffect(() => {
    const before = seen.current;
    seen.current = { tasks, drafts };
    // The first reading of either is not a change.
    if ((before.tasks && before.tasks !== tasks) || (before.drafts && before.drafts !== drafts)) void refetch();
  }, [tasks, drafts, refetch]);
  return waiting;
}
export type Waiting = ReturnType<typeof useWaiting>;
