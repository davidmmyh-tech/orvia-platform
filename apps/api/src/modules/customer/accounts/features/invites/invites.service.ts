import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import type { Prisma } from "../../../../../generated/prisma/client";
import type { Locale } from "../../../../../generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, userActor } from "../../../../../infra/audit/audit.module";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { FeatureFlags } from "../../../../admin/flags/flags.module";
import { type AuthenticatedUser, DashboardLinks, EmailQuota, INVITE_TOKEN_MS, newToken, normalizeEmail } from "../../../auth/auth.module";
import { Entitlements } from "../../../entitlements/entitlements.module";
import { Notifications } from "../../../notifications/notifications.module";
import { AccountsEvent } from "../../domain/accounts.events";
import { notFound, unknownWorkspaces } from "../../domain/errors";
import type { Membership } from "../../domain/membership";
import { isUuid } from "../../domain/uuid";
import { joinNames } from "../../domain/workspace-names";
import type { InviteDto } from "./invites.dto";

const inviteSelect = {
  id: true,
  email: true,
  expiresAt: true,
  createdAt: true,
  invitedBy: { select: { user: { select: { name: true } } } },
  workspaces: { select: { workspace: { select: { id: true, name: true, createdAt: true } } } },
} satisfies Prisma.InviteSelect;

type InviteRow = Prisma.InviteGetPayload<{ select: typeof inviteSelect }>;

const toDto = (row: InviteRow): InviteDto => ({
  id: row.id,
  email: row.email,
  invitedByName: row.invitedBy?.user.name ?? null,
  expiresAt: row.expiresAt.toISOString(),
  createdAt: row.createdAt.toISOString(),
  workspaces: row.workspaces
    .map((w) => w.workspace)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map(({ id, name }) => ({ id, name })),
});

/** The owner and admins' side of invites (members-and-workspaces.md). Accepting is AcceptInviteService. */
@Injectable()
export class InvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly entitlements: Entitlements,
    private readonly flags: FeatureFlags,
    private readonly quota: EmailQuota,
    private readonly links: DashboardLinks,
    private readonly notifications: Notifications,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(InvitesService.name);
  }

  /** Invites still waiting, newest first. Expired ones are not listed (the daily job removes them). */
  async list(accountId: string): Promise<InviteDto[]> {
    const rows = await this.prisma.invite.findMany({ where: { accountId, expiresAt: { gt: this.clock.now() } }, orderBy: { createdAt: "desc" }, select: inviteSelect });
    return rows.map(toDto);
  }

  /** Creates the invite, replacing an open one for the same email, and emails the link. */
  async create(caller: Membership, inviter: AuthenticatedUser, rawEmail: string, workspaceIds: string[]): Promise<InviteDto> {
    await this.assertOpen();
    const email = normalizeEmail(rawEmail);
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { locale: true, memberships: { where: { accountId: caller.accountId }, select: { id: true } } } });
    if (existing && existing.memberships.length > 0) throw new AppException(ErrorCode.already_member, HttpStatus.CONFLICT, "Already a member of this account");
    const workspaces = await this.prisma.workspace.findMany({ where: { accountId: caller.accountId, id: { in: workspaceIds } }, orderBy: { createdAt: "asc" }, select: { name: true } });
    if (workspaces.length !== workspaceIds.length) throw unknownWorkspaces();
    await this.takeQuota(email);

    const { token, hash } = newToken();
    const now = this.clock.now();
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.invite.deleteMany({ where: { accountId: caller.accountId, email } });
      // A replaced invite frees its place first; the new one needs a place in the plan.
      await this.entitlements.check(tx, caller.accountId, "users");
      const created = await tx.invite.create({
        data: {
          accountId: caller.accountId,
          email,
          tokenHash: hash,
          invitedById: caller.memberId,
          expiresAt: new Date(now.getTime() + INVITE_TOKEN_MS),
          createdAt: now,
          workspaces: { create: workspaceIds.map((workspaceId) => ({ workspaceId })) },
        },
        select: inviteSelect,
      });
      await this.audit.record(
        { actor: userActor(inviter.id), action: AuditAction.inviteCreated, target: { type: AuditTarget.invite, id: created.id }, after: { accountId: caller.accountId, workspaceIds: [...workspaceIds].sort().join(",") } },
        tx,
      );
      return created;
    });

    await this.sendEmail(email, existing?.locale ?? inviter.locale, inviter.name, workspaces.map((w) => w.name), token, `invite-${row.id}`);
    this.logger.info({ event: AccountsEvent.inviteCreated, accountId: caller.accountId, inviteId: row.id, workspaces: workspaceIds.length }, "Invite created");
    return toDto(row);
  }

  /** A new link and seven more days; the old link stops working. */
  async resend(caller: Membership, inviter: AuthenticatedUser, inviteId: string): Promise<InviteDto> {
    await this.assertOpen();
    const invite = await this.find(caller.accountId, inviteId);
    await this.takeQuota(invite.email);
    const { token, hash } = newToken();
    const now = this.clock.now();
    const row = await this.prisma.invite.update({ where: { id: invite.id }, data: { tokenHash: hash, expiresAt: new Date(now.getTime() + INVITE_TOKEN_MS) }, select: inviteSelect });
    const user = await this.prisma.user.findUnique({ where: { email: row.email }, select: { locale: true } });
    const dto = toDto(row);
    await this.sendEmail(row.email, user?.locale ?? inviter.locale, inviter.name, dto.workspaces.map((w) => w.name), token, `invite-${row.id}-${now.getTime()}`);
    this.logger.info({ event: AccountsEvent.inviteResent, accountId: caller.accountId, inviteId: row.id }, "Invite resent");
    return dto;
  }

  async revoke(caller: Membership, actorUserId: string, inviteId: string): Promise<void> {
    const invite = await this.find(caller.accountId, inviteId);
    await this.prisma.$transaction(async (tx) => {
      await tx.invite.delete({ where: { id: invite.id } });
      await this.audit.record({ actor: userActor(actorUserId), action: AuditAction.inviteRevoked, target: { type: AuditTarget.invite, id: invite.id } }, tx);
    });
    this.logger.info({ event: AccountsEvent.inviteRevoked, accountId: caller.accountId, inviteId: invite.id }, "Invite revoked");
  }

  /** The kill switch: `customer_invites` off stops new invites; sent ones still work. */
  private async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("customer_invites"))) throw new AppException(ErrorCode.invites_closed, HttpStatus.FORBIDDEN, "Invites are closed");
  }

  /** At most 3 invite emails an hour to one address. The inviter is signed in, so saying so reveals nothing. */
  private async takeQuota(email: string): Promise<void> {
    if (!(await this.quota.take("invite", email))) throw new AppException(ErrorCode.rate_limited, HttpStatus.TOO_MANY_REQUESTS, "Too many invite emails to this address");
  }

  private async find(accountId: string, inviteId: string) {
    if (!isUuid(inviteId)) throw notFound();
    const invite = await this.prisma.invite.findFirst({ where: { id: inviteId, accountId, expiresAt: { gt: this.clock.now() } }, select: { id: true, email: true } });
    if (!invite) throw notFound();
    return invite;
  }

  private async sendEmail(to: string, locale: Locale, inviterName: string, workspaceNames: string[], token: string, key: string): Promise<void> {
    await this.notifications.send({ template: "invite", to, locale, params: { inviterName, workspaces: joinNames(workspaceNames, locale), link: this.links.invite(token) } }, key);
  }
}
