import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppConfig } from "@/config/app-config";
import type { LimitFeature } from "@/generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { Credits } from "./credits";
import { Entitlements } from "./entitlements";
import type { AccountLimitsDto, GiftNoticesDto, GiveGiftDto } from "./entitlements.dto";
import { GiftsEvent } from "./entitlements.events";
import { accountNotFound, giftNotFound, invalidField } from "./errors";

/**
 * Gifts (docs/features/billing/gifts.md): what staff give one account on top of its plan, for good:
 * AI credits, storage, people or workspaces. Credits go into the balance that never expires; the
 * rest raise the plan's limit (Entitlements.plan adds them). A gift can be taken back; nothing the
 * customer made is ever deleted by that. Every gift and take-back is an audit event, and the
 * account's owner is told of a gift by email.
 */
@Injectable()
export class Gifts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: Entitlements,
    private readonly credits: Credits,
    private readonly audit: AuditLog,
    private readonly notifications: Notifications,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Gifts.name);
  }

  async give(accountId: string, body: GiveGiftDto, actorId: string): Promise<AccountLimitsDto> {
    await this.assertAccount(accountId);
    const reason = body.reason.trim();
    const message = body.message?.trim() || null;
    const { feature, quantity } = body;
    // Nothing to add to what is unlimited: refused, so a gift never sits unseen and starts
    // counting later, when the plan changes.
    if (feature !== "customDesigns" && (await this.entitlements.plan(accountId)).limits[feature].unlimited) throw invalidField("feature", "unlimited");
    const gift = await this.prisma.$transaction(async (tx) => {
      const made = await tx.accountGift.create({ data: { accountId, feature, quantity, reason, message, givenById: actorId, givenAt: this.clock.now() }, select: { id: true } });
      if (feature === "aiCredits") await this.credits.addGift(tx, accountId, quantity, made.id);
      await this.audit.record(
        { actor: staffActor(actorId), action: AuditAction.accountGiftGiven, target: { type: AuditTarget.account, id: accountId }, after: { giftId: made.id, feature, quantity, reason, withMessage: message !== null } },
        tx,
      );
      return made;
    });
    this.logger.info({ event: GiftsEvent.given, accountId, giftId: gift.id, feature, quantity, actorId }, "Gift given");
    await this.tellOwner(accountId, gift.id, feature, quantity, message);
    return this.entitlements.forStaff(accountId);
  }

  /**
   * Takes a gift back: it no longer counts. Credits: what is left of it leaves the balance, never
   * more than the balance holds. Storage, people and workspaces: the limit drops; what is already
   * there stays, and nothing more can be added until the account is back under its limit.
   * Taking back one already taken back changes nothing.
   */
  async revoke(accountId: string, giftId: string, reason: string, actorId: string): Promise<AccountLimitsDto> {
    await this.assertAccount(accountId);
    const done = await this.prisma.$transaction(async (tx) => {
      // The account row is the lock every limit check takes: a take-back and an add cannot cross.
      await tx.$queryRaw`SELECT 1 FROM "accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
      const gift = await tx.accountGift.findFirst({ where: { id: giftId, accountId }, select: { feature: true, quantity: true, revokedAt: true } });
      if (!gift) throw giftNotFound();
      if (gift.revokedAt) return null;
      const takenBack = gift.feature === "aiCredits" ? await this.credits.removeGift(tx, accountId, gift.quantity, giftId) : null;
      await tx.accountGift.update({ where: { id: giftId }, data: { revokedAt: this.clock.now(), revokedById: actorId, revokeReason: reason.trim(), takenBack } });
      await this.audit.record(
        {
          actor: staffActor(actorId),
          action: AuditAction.accountGiftRevoked,
          target: { type: AuditTarget.account, id: accountId },
          before: { giftId, feature: gift.feature, quantity: gift.quantity },
          after: { giftId, feature: gift.feature, quantity: 0, takenBack, reason: reason.trim() },
        },
        tx,
      );
      return { feature: gift.feature, takenBack };
    });
    if (done) this.logger.info({ event: GiftsEvent.revoked, accountId, giftId, feature: done.feature, takenBack: done.takenBack, actorId }, "Gift taken back");
    return this.entitlements.forStaff(accountId);
  }

  /**
   * The gifts one person has not been shown yet: given since they joined the account and not
   * taken back. Oldest first, at most 20.
   */
  async unseen(accountId: string, memberId: string): Promise<GiftNoticesDto> {
    const member = await this.prisma.accountMember.findFirst({ where: { id: memberId, accountId }, select: { userId: true, createdAt: true } });
    if (!member) return { gifts: [] };
    const gifts = await this.prisma.accountGift.findMany({
      where: { accountId, revokedAt: null, givenAt: { gte: member.createdAt }, views: { none: { userId: member.userId } } },
      orderBy: { givenAt: "asc" },
      take: 20,
      select: { id: true, feature: true, quantity: true, message: true, givenAt: true },
    });
    return { gifts };
  }

  /** This person has been shown every gift of the account so far. Twice changes nothing. */
  async markSeen(accountId: string, memberId: string): Promise<void> {
    const member = await this.prisma.accountMember.findFirst({ where: { id: memberId, accountId }, select: { userId: true } });
    if (!member) return;
    const gifts = await this.prisma.accountGift.findMany({ where: { accountId, views: { none: { userId: member.userId } } }, select: { id: true } });
    if (!gifts.length) return;
    const seenAt = this.clock.now();
    await this.prisma.accountGiftView.createMany({ data: gifts.map((gift) => ({ giftId: gift.id, userId: member.userId, seenAt })), skipDuplicates: true });
  }

  /** The email to the owner. An account with no owner left: nobody is told. Never fails the gift. */
  private async tellOwner(accountId: string, giftId: string, feature: LimitFeature, quantity: number, message: string | null): Promise<void> {
    try {
      const owner = await this.prisma.accountMember.findFirst({ where: { accountId, role: "owner" }, select: { user: { select: { name: true, email: true, locale: true } } } });
      if (!owner) return;
      const link = `${this.config.get("DASHBOARD_URL").replace(/\/+$/, "")}/accounts/${accountId}/billing`;
      await this.notifications.send({ template: "gift_received", to: owner.user.email, locale: owner.user.locale, params: { name: owner.user.name, feature, quantity, message, link } }, `gift-${giftId}`);
    } catch (err) {
      this.logger.error({ event: GiftsEvent.emailFailed, accountId, giftId, err }, "Gift email not queued");
    }
  }

  private async assertAccount(accountId: string): Promise<void> {
    if (!(await this.prisma.account.findUnique({ where: { id: accountId }, select: { id: true } }))) throw accountNotFound();
  }
}
