import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { emailHash } from "@/modules/core/notifications/notifications.module";
import { Credits } from "./credits";
import { FreeAccountEvent } from "./entitlements.events";
import { FREE_ACCOUNT_SETTING_ID } from "./limit-rules";

/**
 * The free account's AI credits (free-account.md): given once, at activation, as staff set them
 * then, into the balance that never expires; once per owner email, even after the account is
 * deleted. Never renewed, and a later change of the setting gives nobody more.
 */
@Injectable()
export class FreeCredits {
  constructor(
    private readonly credits: Credits,
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(FreeCredits.name);
  }

  /**
   * Forgets that an email had the free credits, so its next account gets them again. Only for an
   * account staff deleted by hand (a test account, deleting-accounts-and-users.md): an owner who
   * deletes their own account keeps the mark, which is what stops the credits being taken twice.
   */
  async forget(email: string): Promise<void> {
    const { count } = await this.prisma.freeCreditClaim.deleteMany({ where: { emailHash: emailHash(email) } });
    if (count > 0) this.logger.info({ event: FreeAccountEvent.claimForgotten }, "Free credits claim forgotten after a staff deletion");
  }

  /** Gives or refuses the account's free credits, once, inside the transaction that activates it. Returns the credits given. */
  async decide(tx: Prisma.TransactionClient, accountId: string): Promise<number> {
    const now = this.clock.now();
    const account = await tx.account.findUnique({ where: { id: accountId }, select: { activatedAt: true, freeCreditsDecidedAt: true } });
    if (!account?.activatedAt || account.freeCreditsDecidedAt) return 0;
    await tx.account.update({ where: { id: accountId }, data: { freeCreditsDecidedAt: now } });

    const setting = await tx.freeAccountSetting.findUnique({ where: { id: FREE_ACCOUNT_SETTING_ID }, select: { aiCredits: true } });
    const amount = setting?.aiCredits ?? 0;
    if (amount <= 0) {
      this.logger.info({ event: FreeAccountEvent.notGiven, accountId, reason: "none_set" }, "No free credits: none are set");
      return 0;
    }
    const owner = await tx.accountMember.findFirst({ where: { accountId, role: "owner" }, select: { user: { select: { email: true } } } });
    if (!owner) {
      this.logger.info({ event: FreeAccountEvent.notGiven, accountId, reason: "no_owner" }, "No free credits: no owner");
      return 0;
    }
    const claimed = await tx.freeCreditClaim.createMany({ data: [{ emailHash: emailHash(owner.user.email), claimedAt: now }], skipDuplicates: true });
    if (claimed.count === 0) {
      this.logger.info({ event: FreeAccountEvent.notGiven, accountId, reason: "email_had_them" }, "No free credits: the owner's email had them");
      return 0;
    }
    await this.credits.addFree(tx, accountId, amount);
    this.logger.info({ event: FreeAccountEvent.given, accountId, credits: amount }, "Free credits given");
    return amount;
  }
}
