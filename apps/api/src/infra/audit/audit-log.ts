import { Injectable } from "@nestjs/common";
import { currentRequestId } from "../../common/responses/request-id.middleware";
import type { Prisma } from "../../generated/prisma/client";
import type { AuditActorType } from "../../generated/prisma/enums";
import { Clock } from "../clock/clock";
import { PrismaService } from "../database/prisma.service";
import type { AuditAction, AuditTarget } from "./audit-actions";

export interface AuditActor {
  type: AuditActorType;
  /** Null for `system`. */
  id: string | null;
}

/** For a change made by a staff member, or on the server with no one signed in (`actorId` null). */
export const staffActor = (actorId: string | null): AuditActor => (actorId ? { type: "staff", id: actorId } : { type: "system", id: null });

/** For a change made by a signed-in customer. */
export const userActor = (userId: string): AuditActor => ({ type: "user", id: userId });

/** A scheduled job acting on its own (the purge of deleted accounts). */
export const systemActor = (): AuditActor => ({ type: "system", id: null });

/** A flat object of changed fields. Ids and enums only: never secrets, names, emails or content. */
export type AuditFields = Record<string, string | number | boolean | null>;

export interface AuditEntry {
  actor: AuditActor;
  action: AuditAction;
  target: { type: AuditTarget; id: string };
  before?: AuditFields;
  after?: AuditFields;
}

/** The client to write with: pass the transaction client so the record commits with the change. */
type AuditWriter = Pick<Prisma.TransactionClient, "auditEvent">;

/**
 * Writes audit events (backend-logging, "Audit events"): who changed what, kept for good.
 * Logs can be dropped; these cannot. The request id comes from the request being handled.
 */
@Injectable()
export class AuditLog {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  async record(entry: AuditEntry, db: AuditWriter = this.prisma): Promise<void> {
    await db.auditEvent.create({
      data: {
        occurredAt: this.clock.now(),
        actorType: entry.actor.type,
        actorId: entry.actor.id,
        action: entry.action,
        targetType: entry.target.type,
        targetId: entry.target.id,
        before: entry.before,
        after: entry.after,
        requestId: currentRequestId() ?? null,
      },
    });
  }
}
