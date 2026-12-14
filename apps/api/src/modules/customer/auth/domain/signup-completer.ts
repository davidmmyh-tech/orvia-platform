import { Injectable } from "@nestjs/common";
import type { Prisma } from "../../../../generated/prisma/client";
import type { PendingSignup } from "../../../../generated/prisma/client";
import { Clock } from "../../../../infra/clock/clock";
import { Trials } from "../../entitlements/entitlements.module";
import { currencyFor } from "./currency";

export type CompletedSignup = { userId: string; accountId: string; workspaceId: string; trialStarted: boolean };

/**
 * Turns a pending sign-up into the user, their account, its first workspace and the owner
 * membership, and removes every other pending sign-up for that email. Used when the link is
 * opened, and when staff verify by hand. Runs inside the caller's transaction.
 */
@Injectable()
export class SignupCompleter {
  constructor(
    private readonly clock: Clock,
    private readonly trials: Trials,
  ) {}

  /**
   * `activate`: opening the link is the first sign-in, which starts the trial. Staff verifying
   * by hand signs nobody in, so the first sign-in activates instead. When `trialStarted`, the
   * caller announces it after the transaction (Trials.announce).
   * Returns null when the email already belongs to a user (an older attempt won the race).
   */
  async complete(tx: Prisma.TransactionClient, pending: PendingSignup, { activate }: { activate: boolean }): Promise<CompletedSignup | null> {
    const now = this.clock.now();
    await tx.pendingSignup.deleteMany({ where: { email: pending.email } });
    if (await tx.user.findUnique({ where: { email: pending.email }, select: { id: true } })) return null;

    const user = await tx.user.create({
      data: { email: pending.email, name: pending.name, passwordHash: pending.passwordHash, locale: pending.locale, createdAt: now, lastLoginAt: activate ? now : null },
    });
    return this.openAccount(tx, user.id, { businessName: pending.businessName, billingCountry: pending.billingCountry, activate });
  }

  /**
   * The account, its first workspace and the owner membership for a user who owns none: at
   * sign-up, and when a user who only ever joined others starts their own (users_startAccount).
   */
  async openAccount(
    tx: Prisma.TransactionClient,
    userId: string,
    { businessName, billingCountry, activate }: { businessName: string; billingCountry: string; activate: boolean },
  ): Promise<CompletedSignup> {
    const now = this.clock.now();
    const account = await tx.account.create({
      data: { billingCountry, currency: currencyFor(billingCountry), activatedAt: activate ? now : null, createdAt: now },
    });
    await tx.accountMember.create({ data: { accountId: account.id, userId, role: "owner", createdAt: now } });
    const workspace = await tx.workspace.create({ data: { accountId: account.id, name: businessName, createdAt: now } });
    const trialStarted = activate ? await this.trials.decide(tx, account.id) : false;
    return { userId, accountId: account.id, workspaceId: workspace.id, trialStarted };
  }
}
