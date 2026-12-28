import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef } from "react";
import { waitingKey } from "../review/waiting-key";
import { meQuery } from "../session";

/**
 * Some of the team's work ended, well or not: what waits for the person and the credits the account
 * has left (`me`) are read again, wherever they show. One place for it, so every kind of work that
 * uses credits is counted the same way.
 */
export function workEnded(queryClient: QueryClient, workspaceId: string): void {
  void queryClient.invalidateQueries({ queryKey: waitingKey(workspaceId) });
  void queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
}

/** The same for one run that is followed: once, as it stops `going`, with what else its reader reads again then (`also`). */
export function useWorkEnded(workspaceId: string, going: boolean, also?: () => void): void {
  const queryClient = useQueryClient();
  const was = useRef(going);
  const ended = useEffectEvent(() => {
    also?.();
    workEnded(queryClient, workspaceId);
  });
  useEffect(() => {
    if (was.current && !going) ended();
    was.current = going;
  }, [going]);
}
