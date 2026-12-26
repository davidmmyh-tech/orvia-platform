import { useQuery } from "@tanstack/react-query";
import { draftsQuery } from "../../shared/catalog-queries";

/**
 * How many of the Store manager's drafts wait for the person's answer (commerce/store-manager.md):
 * the ones the API lists as `done` and not decided. For the Dashboard's "Waiting for you". 0 while
 * it loads or when it does not: the products page shows every state. Nothing is asked while
 * `enabled` is false.
 */
export function useDraftsWaiting(workspaceId: string, enabled: boolean): number {
  const drafts = useQuery({ ...draftsQuery(workspaceId), enabled });
  return enabled ? (drafts.data?.filter((draft) => draft.status === "done").length ?? 0) : 0;
}
