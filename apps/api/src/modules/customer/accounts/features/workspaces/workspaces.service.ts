import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { AccountsEvent, lastWorkspace } from "@/modules/core/accounts/accounts.module";
import type { MeWorkspaceDto } from "@/modules/core/auth/auth.module";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { Stores } from "@/modules/core/sites/sites.module";

/**
 * Adding, renaming and deleting an account's workspaces (members-and-workspaces.md). Who may call
 * what is the controller's job. Names are customer content: the audit event and logs keep ids only.
 */
@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly entitlements: Entitlements,
    private readonly notifications: Notifications,
    private readonly stores: Stores,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(WorkspacesService.name);
  }

  /** Adds a workspace, within the account's limit, checked in the same transaction. */
  async create(accountId: string, name: string, userId: string): Promise<MeWorkspaceDto> {
    const workspace = await this.prisma.$transaction(async (tx) => {
      await this.entitlements.check(tx, accountId, "workspaces");
      const created = await tx.workspace.create({ data: { accountId, name: name.trim(), createdAt: this.clock.now() }, select: { id: true, accountId: true, name: true } });
      await this.audit.record({ actor: userActor(userId), action: AuditAction.workspaceCreated, target: { type: AuditTarget.workspace, id: created.id }, after: { accountId } }, tx);
      return created;
    });
    this.logger.info({ event: AccountsEvent.workspaceCreated, accountId, workspaceId: workspace.id }, "Workspace created");
    return { ...workspace, locked: false };
  }

  async rename(workspaceId: string, name: string, userId: string): Promise<MeWorkspaceDto> {
    const workspace = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.workspace.update({ where: { id: workspaceId }, data: { name: name.trim() }, select: { id: true, accountId: true, name: true } });
      await this.audit.record({ actor: userActor(userId), action: AuditAction.workspaceRenamed, target: { type: AuditTarget.workspace, id: saved.id } }, tx);
      return saved;
    });
    this.logger.info({ event: AccountsEvent.workspaceRenamed, accountId: workspace.accountId, workspaceId }, "Workspace renamed");
    // A locked workspace is refused before it gets here (AccountAccessGuard).
    return { ...workspace, locked: false };
  }

  /**
   * Deletes the workspace and everything in it, at once. The account row is locked first, so two
   * deletes at the same time cannot remove the last two workspaces. Invites that gave only this
   * workspace go too: they would let someone join with nothing to open.
   */
  async delete(accountId: string, workspaceId: string, userId: string): Promise<void> {
    const { name, members, invites } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM accounts WHERE id = ${accountId}::uuid FOR UPDATE`;
      if ((await tx.workspace.count({ where: { accountId } })) <= 1) throw lastWorkspace();

      const workspace = await tx.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { name: true } });
      const access = await tx.workspaceAccess.findMany({ where: { workspaceId }, select: { member: { select: { id: true, user: { select: { name: true, email: true, locale: true } } } } } });
      const onlyThis = await tx.invite.findMany({ where: { accountId, workspaces: { every: { workspaceId } } }, select: { id: true } });
      await tx.invite.deleteMany({ where: { id: { in: onlyThis.map((i) => i.id) } } });
      // Its store goes with it; the store's address stays held for a while (sites/publishing.md).
      await this.stores.holdAddressOfDeleted(tx, workspaceId, accountId);
      // Access rows and invite links to it go with it (ON DELETE CASCADE).
      await tx.workspace.delete({ where: { id: workspaceId } });
      await this.audit.record({ actor: userActor(userId), action: AuditAction.workspaceDeleted, target: { type: AuditTarget.workspace, id: workspaceId }, before: { accountId, invitesRemoved: onlyThis.length } }, tx);
      return { name: workspace.name, members: access.map((a) => ({ memberId: a.member.id, ...a.member.user })), invites: onlyThis.length };
    });

    // Job ids are logged: the key holds ids, never the address.
    for (const member of members) {
      await this.notifications.send({ template: "workspace_deleted", to: member.email, locale: member.locale, params: { name: member.name, workspace: name } }, `workspace-deleted-${workspaceId}-${member.memberId}`);
    }
    this.logger.info({ event: AccountsEvent.workspaceDeleted, accountId, workspaceId, membersNotified: members.length, invitesRemoved: invites }, "Workspace deleted");
  }
}
