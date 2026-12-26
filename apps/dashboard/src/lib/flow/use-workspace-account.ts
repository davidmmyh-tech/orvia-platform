import { useQuery } from "@tanstack/react-query";
import { type Me, meQuery } from "../session";

/**
 * The account a workspace belongs to, as `me` carries it: the person's role in it, its plan and the
 * credits it has left. For a part of a page that is not handed the account by its route. Undefined
 * until `me` is known, and while `enabled` is false (nothing is asked then).
 */
export function useWorkspaceAccount(workspaceId: string, enabled = true): Me["accounts"][number] | undefined {
  const me = useQuery({ ...meQuery, enabled }).data;
  if (!enabled || !me) return undefined;
  const accountId = me.workspaces.find((workspace) => workspace.id === workspaceId)?.accountId;
  return me.accounts.find((account) => account.id === accountId);
}
