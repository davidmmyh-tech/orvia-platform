import { Injectable } from "@nestjs/common";
import type { Prisma } from "../../../../generated/prisma/client";
import type { PendingSignup } from "../../../../generated/prisma/client";
import { Clock } from "../../../../infra/clock/clock";
import { currencyFor } from "./currency";

export type CompletedSignup = { userId: string; accountId: string; workspaceId: string };

/**
 * Turns a pending sign-up into the user, their account, its first workspace and the admin
 * membership, and removes every other pending sign-up for that email. Used when the link is
 * opened, and when staff verify by hand. Runs inside the caller's transaction.
 */
@Injectable()
export class SignupCompleter {
  constructor(private readonly clock: Clock) {}

  /**
   * `activate`: opening the link is the first sign-in, which starts the trial. Staff verifying
   * by hand signs nobody in, so the first sign-in activates instead.
   * Returns null when the email already belongs to a user (an older attempt won the race).
   */
  async complete(tx: Prisma.TransactionClient, pending: PendingSignup, { activate }: { activate: boolean }): Promise<CompletedSignup | null> {
    const now = this.clock.now();
    await tx.pendingSignup.deleteMany({ where: { email: pending.email } });
    if (await tx.user.findUnique({ where: { email: pending.email }, select: { id: true } })) return null;

    const user = await tx.user.create({
      data: { email: pending.email, name: pending.name, passwordHash: pending.passwordHash, locale: pending.locale, createdAt: now, lastLoginAt: activate ? now : null },
    });
    const account = await tx.account.create({
      data: { billingCountry: pending.billingCountry, currency: currencyFor(pending.billingCountry), activatedAt: activate ? now : null, createdAt: now },
    });
    await tx.accountMember.create({ data: { accountId: account.id, userId: user.id, role: "admin", createdAt: now } });
    const workspace = await tx.workspace.create({ data: { accountId: account.id, name: pending.businessName, createdAt: now } });
    return { userId: user.id, accountId: account.id, workspaceId: workspace.id };
  }
}
