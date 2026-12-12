import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import type { EmailSuppressionReason } from "../../../../generated/prisma/enums";

/** How an address is stored and matched: SHA-256 of the trimmed, lower-cased address. Never the address. */
export const emailHash = (email: string): string => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

/** The first characters of a hash: enough to tell rows apart in a log line, not to find an address. */
export const hashPrefix = (hash: string): string => hash.slice(0, 8);

export interface Suppression {
  reason: EmailSuppressionReason;
  createdAt: Date;
}

/**
 * Addresses Orvia stops emailing after a permanent bounce or a spam complaint
 * (admin-views-bounces-and-recovery.md, Email bounces). The first reason is kept.
 */
@Injectable()
export class EmailSuppressions {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  async find(email: string): Promise<Suppression | null> {
    return this.prisma.emailSuppression.findUnique({ where: { emailHash: emailHash(email) }, select: { reason: true, createdAt: true } });
  }

  async isSuppressed(email: string): Promise<boolean> {
    return (await this.prisma.emailSuppression.count({ where: { emailHash: emailHash(email) } })) > 0;
  }

  /** Adds the addresses not already suppressed; a repeated event changes nothing. Returns the hashes added. */
  async suppress(recipients: string[], reason: EmailSuppressionReason, providerEventId: string): Promise<string[]> {
    const hashes = [...new Set(recipients.map(emailHash))];
    const added = await this.prisma.emailSuppression.createManyAndReturn({
      data: hashes.map((hash) => ({ emailHash: hash, reason, providerEventId, createdAt: this.clock.now() })),
      skipDuplicates: true,
      select: { emailHash: true },
    });
    return added.map((row) => row.emailHash);
  }

  /** Lifts the suppression; false when the address was not suppressed. */
  async lift(email: string): Promise<boolean> {
    const { count } = await this.prisma.emailSuppression.deleteMany({ where: { emailHash: emailHash(email) } });
    return count > 0;
  }
}
