import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AuditAction, AuditLog, AuditTarget, userActor } from "../../../../../infra/audit/audit.module";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { Notifications } from "../../../notifications/notifications.module";
import { AccountsEvent } from "../../domain/accounts.events";
import { manages } from "../../domain/account-access.guard";
import { forbidden, notFound, ownerCannotLeave, unknownWorkspaces } from "../../domain/errors";
import type { Membership } from "../../domain/membership";
import { isUuid } from "../../domain/uuid";
import { joinNames } from "../../domain/workspace-names";
import type { AccountRole } from "../../../../../generated/prisma/enums";
import type { MemberDto } from "./members.dto";

const ORDER: Record<AccountRole, number> = { owner: 0, admin: 1, member: 2 };

const idList = (ids: string[]) => [...ids].sort().join(",");

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly notifications: Notifications,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MembersService.name);
  }

  /** Everyone in the account: the owner, then admins, then members, each by joining date. */
  async list(accountId: string): Promise<MemberDto[]> {
    const [members, workspaces] = await Promise.all([
      this.prisma.accountMember.findMany({
        where: { accountId },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          role: true,
          createdAt: true,
          user: { select: { name: true, email: true } },
          workspaces: { select: { workspace: { select: { id: true, name: true, createdAt: true } } } },
        },
      }),
      this.prisma.workspace.findMany({ where: { accountId }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
    ]);
    return members
      .sort((a, b) => ORDER[a.role] - ORDER[b.role])
      .map((m) => ({
        id: m.id,
        name: m.user.name,
        email: m.user.email,
        role: m.role,
        joinedAt: m.createdAt.toISOString(),
        workspaces:
          manages(m.role)
            ? workspaces
            : m.workspaces
                .map((a) => a.workspace)
                .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
                .map(({ id, name }) => ({ id, name })),
      }));
  }

  /** Replaces a member's workspaces. The owner and admins open all, so theirs have none to change. */
  async setAccess(caller: Membership, actorUserId: string, memberId: string, workspaceIds: string[]): Promise<void> {
    const member = await this.memberOf(caller.accountId, memberId);
    if (manages(member.role)) throw forbidden("The owner and admins open every workspace");
    const found = await this.prisma.workspace.count({ where: { accountId: caller.accountId, id: { in: workspaceIds } } });
    if (found !== workspaceIds.length) throw unknownWorkspaces();

    await this.prisma.$transaction(async (tx) => {
      const before = await tx.workspaceAccess.findMany({ where: { memberId }, select: { workspaceId: true } });
      await tx.workspaceAccess.deleteMany({ where: { memberId } });
      await tx.workspaceAccess.createMany({ data: workspaceIds.map((workspaceId) => ({ memberId, workspaceId })) });
      await this.audit.record(
        {
          actor: userActor(actorUserId),
          action: AuditAction.memberAccessChanged,
          target: { type: AuditTarget.member, id: memberId },
          before: { workspaceIds: idList(before.map((b) => b.workspaceId)) },
          after: { workspaceIds: idList(workspaceIds) },
        },
        tx,
      );
    });
    this.logger.info({ event: AccountsEvent.memberAccessChanged, accountId: caller.accountId, memberId, count: workspaceIds.length }, "Member access changed");
  }

  /**
   * Takes someone out of the account; their user stays. They are told by email. Nobody removes
   * the owner; only the owner removes an admin.
   */
  async remove(caller: Membership, actorUserId: string, memberId: string): Promise<void> {
    const member = await this.memberOf(caller.accountId, memberId);
    if (member.role === "owner") throw ownerCannotLeave();
    if (member.role === "admin" && caller.role !== "owner") throw forbidden("Only the owner removes an admin");

    const removed = await this.prisma.$transaction(async (tx) => {
      const row = await tx.accountMember.delete({
        where: { id: memberId },
        select: { userId: true, user: { select: { name: true, email: true, locale: true } }, workspaces: { select: { workspace: { select: { name: true } } } } },
      });
      await this.audit.record({ actor: userActor(actorUserId), action: AuditAction.memberRemoved, target: { type: AuditTarget.member, id: memberId }, before: { userId: row.userId } }, tx);
      return row;
    });
    const names = removed.workspaces.map((w) => w.workspace.name);
    if (names.length > 0) {
      await this.notifications.send(
        { template: "member_removed", to: removed.user.email, locale: removed.user.locale, params: { name: removed.user.name, workspaces: joinNames(names, removed.user.locale) } },
        `member-removed-${memberId}`,
      );
    }
    this.logger.info({ event: AccountsEvent.memberRemoved, accountId: caller.accountId, memberId }, "Member removed");
  }

  /**
   * The owner makes someone an admin, or an admin a member. An admin needs no workspace rows (they
   * open all); one made a member keeps every workspace, so nothing disappears until it is changed.
   */
  async setRole(caller: Membership, actor: { id: string; name: string }, memberId: string, role: "admin" | "member"): Promise<void> {
    const member = await this.memberOf(caller.accountId, memberId);
    if (member.role === "owner") throw ownerCannotLeave();
    if (member.role === role) return;

    const target = await this.prisma.$transaction(async (tx) => {
      const row = await tx.accountMember.update({ where: { id: memberId }, data: { role }, select: { user: { select: { name: true, email: true, locale: true } } } });
      if (role === "admin") {
        await tx.workspaceAccess.deleteMany({ where: { memberId } });
      } else {
        const workspaces = await tx.workspace.findMany({ where: { accountId: caller.accountId }, select: { id: true } });
        await tx.workspaceAccess.createMany({ data: workspaces.map((w) => ({ memberId, workspaceId: w.id })), skipDuplicates: true });
      }
      await this.audit.record(
        { actor: userActor(actor.id), action: AuditAction.memberRoleChanged, target: { type: AuditTarget.member, id: memberId }, before: { role: member.role }, after: { role } },
        tx,
      );
      return row.user;
    });
    await this.notifications.send(
      { template: "role_changed", to: target.email, locale: target.locale, params: { name: target.name, fromName: actor.name, role } },
      `role-changed-${memberId}-${this.clock.now().getTime()}`,
    );
    this.logger.info({ event: AccountsEvent.memberRoleChanged, accountId: caller.accountId, memberId, from: member.role, to: role }, "Member role changed");
  }

  /** The caller leaves the account. Not the owner: ownership never moves. */
  async leave(caller: Membership, userId: string): Promise<void> {
    if (caller.role === "owner") throw ownerCannotLeave();
    await this.prisma.$transaction(async (tx) => {
      await tx.accountMember.delete({ where: { id: caller.memberId } });
      await this.audit.record({ actor: userActor(userId), action: AuditAction.memberLeft, target: { type: AuditTarget.member, id: caller.memberId }, before: { userId } }, tx);
    });
    this.logger.info({ event: AccountsEvent.memberLeft, accountId: caller.accountId, memberId: caller.memberId }, "Member left");
  }

  private async memberOf(accountId: string, memberId: string) {
    if (!isUuid(memberId)) throw notFound();
    const member = await this.prisma.accountMember.findFirst({ where: { id: memberId, accountId }, select: { role: true } });
    if (!member) throw notFound();
    return member;
  }
}
