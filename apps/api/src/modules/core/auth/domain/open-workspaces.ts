/**
 * Which workspaces a person can open (members-and-workspaces.md): the one rule `loadMe` (the
 * dashboard's first answer) and anything else that acts for "every workspace of mine" (the top
 * bar's counts, a live connection's rooms) read.
 */
import type { PrismaService } from "@/infra/database/prisma.service";

type Ref = { id: string; accountId: string; name: string; createdAt: Date; lockedAt: Date | null };
export interface MembershipWorkspaces {
  role: string;
  account: { workspaces: Ref[] };
  workspaces: Array<{ workspace: Ref }>;
}

/** The owner and admins open every workspace of the account; a member those given to them, oldest first. Pure. */
export function opensOf(membership: MembershipWorkspaces): Ref[] {
  return membership.role !== "member" ? membership.account.workspaces : membership.workspaces.map((access) => access.workspace).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

const REF = { id: true, accountId: true, name: true, createdAt: true, lockedAt: true } as const;

/**
 * The workspaces a person can open and use now: none of an account scheduled for deletion (as
 * `loadMe`) or suspended (its pages are closed).
 */
export async function openWorkspaces(prisma: PrismaService, userId: string): Promise<Array<{ id: string; accountId: string; name: string }>> {
  const memberships = await prisma.accountMember.findMany({
    where: { userId, account: { suspensions: { none: { liftedAt: null } } } },
    orderBy: { createdAt: "asc" },
    select: { role: true, accountId: true, account: { select: { workspaces: { orderBy: { createdAt: "asc" }, select: REF } } }, workspaces: { select: { workspace: { select: REF } } } },
  });
  // Deletions are kept apart from accounts (no relation): asked on their own.
  const leaving = new Set((await prisma.accountDeletion.findMany({ where: { accountId: { in: memberships.map((m) => m.accountId) }, status: "scheduled" }, select: { accountId: true } })).map((d) => d.accountId));
  return memberships.filter((m) => !leaving.has(m.accountId)).flatMap((m) => opensOf(m).map(({ id, accountId, name }) => ({ id, accountId, name })));
}
