import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { draftsQuery } from "@/modules/catalog";
import { taskListQuery } from "@/modules/team";
import { waitingQuery } from "../../shared/chat-queries";
import { keepOpened, type WaitingRow, waitingRows } from "./waiting-rules";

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

/** The list while it is open: its rows, which one is open, and those opened here kept once they are answered. */
export function useWaitingRows(waiting: Waiting) {
  const [open, setOpen] = useState("");
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [rows, setRows] = useState<WaitingRow[]>([]);
  const [read, setRead] = useState<Waiting["data"]>(undefined);
  if (waiting.data !== read) {
    setRead(waiting.data);
    setRows(keepOpened(rows, waitingRows(waiting.data ?? []), opened));
  }
  return {
    rows,
    open,
    toggle: (key: string) => {
      setOpen(key);
      if (key) setOpened((now) => new Set(now).add(key));
    },
  };
}
