import { optimisticUpdate } from "@orvistra/api-client/query";
import { useMutation } from "@tanstack/react-query";
import { membersQuery } from "../../shared/account-queries";
import { type Member, setMemberRole } from "../../shared/account.service";

/** The list with one person's role changed, as it will be once saved. Pure. */
export function applyRole(list: Member[], memberId: string, role: "admin" | "member"): Member[] {
  return list.map((m) => (m.id === memberId ? { ...m, role } : m));
}

/**
 * The owner's "Make admin" / "Make member": the list shows the change at once, goes back if the
 * API refuses, and refetches when done (the workspaces column follows the role).
 */
export function useMemberRole(accountId: string, member: Member) {
  const next = member.role === "admin" ? ("member" as const) : ("admin" as const);
  const change = useMutation({
    mutationFn: (role: "admin" | "member") => setMemberRole(accountId, member.id, role),
    ...optimisticUpdate<Member[], "admin" | "member">({
      queryKey: membersQuery(accountId).queryKey,
      apply: (list, role) => applyRole(list, member.id, role),
    }),
  });
  return { next, switchRole: () => change.mutate(next), error: change.error };
}
