import { Injectable, NotFoundException } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { normalizeEmail, SignupCompleter } from "@/modules/core/auth/auth.module";
import { type PendingSignupDto, toPendingSignup, type VerifiedSignupDto } from "./pending-signup.dto";
import { UsersEvent } from "./users.events";

/** Sign-ups still waiting for their link, as staff see them and verify them by hand (sign-up-and-sign-in.md). */
@Injectable()
export class PendingSignups {
  constructor(
    private readonly prisma: PrismaService,
    private readonly completer: SignupCompleter,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PendingSignups.name);
  }

  /** The ones still waiting for this exact email, newest first. */
  async list(email: string): Promise<PendingSignupDto[]> {
    const rows = await this.prisma.pendingSignup.findMany({
      where: { email: normalizeEmail(email), expiresAt: { gt: this.clock.now() } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toPendingSignup);
  }

  /** Creates the user, account and workspace as if the link were opened, without signing anyone in. */
  async verify(pendingSignupId: string, actorId: string): Promise<VerifiedSignupDto> {
    const now = this.clock.now();
    const created = await this.prisma.$transaction(async (tx) => {
      const pending = await tx.pendingSignup.findUnique({ where: { id: pendingSignupId } });
      if (!pending || pending.expiresAt <= now) return null;
      const done = await this.completer.complete(tx, pending, { activate: false });
      if (!done) return null;
      await this.audit.record(
        {
          actor: staffActor(actorId),
          action: AuditAction.userEmailVerifiedByStaff,
          target: { type: AuditTarget.user, id: done.userId },
          after: { pendingSignupId, accountId: done.accountId, workspaceId: done.workspaceId },
        },
        tx,
      );
      return done;
    });
    if (!created) throw new NotFoundException("Pending sign-up not found");

    this.logger.info({ event: UsersEvent.pendingSignupVerified, actorId, pendingSignupId, userId: created.userId }, "Sign-up verified by staff");
    await this.counters.add("signups_verified");
    return created;
  }
}
