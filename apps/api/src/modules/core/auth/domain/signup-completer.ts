import { Injectable } from "@nestjs/common";
import type { Prisma } from "@/generated/prisma/client";
import type { PendingSignup } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { FreeCredits } from "@/modules/core/entitlements/entitlements.module";

export type CompletedSignup = { userId: string; accountId: string; workspaceId: string };

/**
 * Turns a pending sign-up into the user, their account, its first workspace and the owner
 * membership, and removes every other pending sign-up for that email. Used when the link is
 * opened, and when staff verify by hand. Runs inside the caller's transaction.
 */
@Injectable()
export class SignupCompleter {
  constructor(
    private readonly clock: Clock,
    private readonly freeCredits: FreeCredits,
  ) {}

  /**
   * `activate`: opening the link is the first sign-in, which gives the free AI credits. Staff
   * verifying by hand signs nobody in, so the first sign-in activates instead.
   * Returns null when the email already belongs to a user (an older attempt won the race).
   */
  async complete(tx: Prisma.TransactionClient, pending: PendingSignup, { activate }: { activate: boolean }): Promise<CompletedSignup | null> {
    const now = this.clock.now();
    await tx.pendingSignup.deleteMany({ where: { email: pending.email } });
    if (await tx.user.findUnique({ where: { email: pending.email }, select: { id: true } })) return null;

    const user = await tx.user.create({
      data: { email: pending.email, name: pending.name, phone: pending.phone, passwordHash: pending.passwordHash, locale: pending.locale, createdAt: now, lastLoginAt: activate ? now : null },
    });
    return this.openAccount(tx, user.id, { businessName: pending.businessName, activate });
  }

  /**
   * The account, its first workspace and the owner membership for a user who owns none: at
   * sign-up, and when a user who only ever joined others starts their own (users_startAccount).
   */
  async openAccount(
    tx: Prisma.TransactionClient,
    userId: string,
    { businessName, activate }: { businessName: string; activate: boolean },
  ): Promise<CompletedSignup> {
    const now = this.clock.now();
    const account = await tx.account.create({
      data: { activatedAt: activate ? now : null, createdAt: now },
    });
    await tx.accountMember.create({ data: { accountId: account.id, userId, role: "owner", createdAt: now } });
    const workspace = await tx.workspace.create({ data: { accountId: account.id, name: businessName, createdAt: now } });
    // A new account is set up before it is used: its first workspace only (onboarding.md).
    await tx.account.update({ where: { id: account.id }, data: { onboardingFrom: now, onboardingWorkspaceId: workspace.id } });
    if (activate) await this.freeCredits.decide(tx, account.id);
    return { userId, accountId: account.id, workspaceId: workspace.id };
  }
}
