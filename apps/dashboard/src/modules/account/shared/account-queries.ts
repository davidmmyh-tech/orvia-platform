/** The account module's reads with their cache keys, and what is read again after a change to the account. */
import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { getAccountDeletion, listInvites, listMembers } from "./account.service";

export const membersQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "members"],
    queryFn: ({ signal }) => listMembers(accountId, signal),
  });

export const invitesQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "invites"],
    queryFn: ({ signal }) => listInvites(accountId, signal),
  });

export const accountDeletionQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "deletion"],
    queryFn: ({ signal }) => getAccountDeletion(accountId, signal),
  });

/** After a change to the account: its lists, and `me` (roles and workspaces live there). */
export async function refreshAccount(accountId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId] }),
    queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  ]);
}
