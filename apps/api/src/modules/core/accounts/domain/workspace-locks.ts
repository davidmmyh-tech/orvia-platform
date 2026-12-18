import type { Prisma } from "@/generated/prisma/client";
import { workspaceLocked } from "./errors";

/**
 * A locked workspace (docs/features/billing/renewing-lines.md): beyond what the account's plan and
 * paid slots cover. It can be read and exported, and nothing runs or changes in it until it is
 * unlocked. The one place that says what "locked" is, for requests (AccountAccessGuard) and for
 * the worker's jobs.
 */

/** In a query: only rows whose workspace is in use. */
export const IN_USE_WORKSPACE = { workspace: { lockedAt: null } } as const;

/** Refuses with `workspace_locked` when the workspace is locked. A workspace that is gone is not this check's to refuse. */
export async function assertWorkspaceInUse(db: Pick<Prisma.TransactionClient, "workspace">, workspaceId: string): Promise<void> {
  if ((await db.workspace.count({ where: { id: workspaceId, lockedAt: { not: null } } })) > 0) throw workspaceLocked();
}
