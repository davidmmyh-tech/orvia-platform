import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AuditAction, AuditLog, AuditTarget, systemActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Files } from "@/modules/core/files/files.module";
import { DELIVER_DAYS, daysAfter, PAY_DAYS, PICTURE_KEEP_DAYS } from "./design-rules";
import { DesignsEvent } from "./designs.events";

/** Pictures deleted in one go, so a long backlog never holds one transaction. */
const PICTURE_BATCH = 200;

/**
 * What moves custom design requests with nobody asking (docs/features/sites/custom-designs.md):
 * an accepted request unpaid for 7 days is cancelled, a ready design counts as delivered once the
 * store switched to it or 14 days passed, and reference pictures go 30 days after a request ends.
 */
@Injectable()
export class DesignUpkeep {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: Files,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DesignUpkeep.name);
  }

  /** The hourly job. One request failing never stops the others. */
  async runTimers(): Promise<{ cancelled: number; delivered: number }> {
    const now = this.clock.now();
    // Not while a payment waits on the provider's page: its outcome decides.
    const unpaid = await this.prisma.designRequest.findMany({
      where: { status: "awaiting_payment", statusSince: { lte: daysAfter(now, -PAY_DAYS) }, NOT: { payment: { status: "pending" } } },
      select: { id: true, workspaceId: true },
    });
    let cancelled = 0;
    for (const row of unpaid) {
      const { count } = await this.prisma.designRequest.updateMany({ where: { id: row.id, status: "awaiting_payment" }, data: { status: "cancelled", statusSince: now, endedAt: now } });
      if (count === 0) continue;
      cancelled += 1;
      await this.audit.record({ actor: systemActor(), action: AuditAction.designCancelled, target: { type: AuditTarget.designRequest, id: row.id }, before: { status: "awaiting_payment" }, after: { status: "cancelled", reason: "not_paid" } });
      this.logger.info({ event: DesignsEvent.cancelled, requestId: row.id, workspaceId: row.workspaceId, by: "timer" }, "Unpaid design request cancelled");
    }

    const ready = await this.prisma.designRequest.findMany({ where: { status: "ready" }, select: { id: true, workspaceId: true, statusSince: true, templateKey: true, workspace: { select: { store: { select: { templateKey: true } } } } } });
    let delivered = 0;
    for (const row of ready) {
      const switched = row.templateKey !== null && row.workspace.store?.templateKey === row.templateKey;
      if (!switched && now < daysAfter(row.statusSince, DELIVER_DAYS)) continue;
      if (await this.deliver(row.id, row.workspaceId, switched ? "switched" : "timer")) delivered += 1;
    }
    this.logger.info({ event: DesignsEvent.timersRan, cancelled, delivered }, "Design timers ran");
    return { cancelled, delivered };
  }

  /** A ready design the store now uses is delivered: asked whenever the store's requests are read, so it shows at once. */
  async deliverIfSwitched(workspaceId: string): Promise<void> {
    const row = await this.prisma.designRequest.findFirst({ where: { workspaceId, status: "ready", templateKey: { not: null } }, select: { id: true, templateKey: true, workspace: { select: { store: { select: { templateKey: true } } } } } });
    if (row && row.workspace.store?.templateKey === row.templateKey) await this.deliver(row.id, workspaceId, "switched");
  }

  /** Requests whose reference pictures are due to go: ended 30 days ago with a picture still kept. */
  countPicturesDue(): Promise<number> {
    return this.prisma.designReference.count({ where: this.picturesDue() });
  }

  /**
   * Deletes reference pictures 30 days after their request ended (decided 2026-12-23), in batches
   * until none is left or time runs out. Each reference keeps its link and note, marked as having
   * lost its picture.
   */
  async removeDuePictures(outOfTime: () => boolean): Promise<{ removed: number; moreLeft: boolean }> {
    let removed = 0;
    for (;;) {
      const due = await this.prisma.designReference.findMany({ where: this.picturesDue(), select: { id: true }, take: PICTURE_BATCH });
      if (due.length === 0) return { removed, moreLeft: false };
      const ids = due.map((row) => row.id);
      await this.prisma.$transaction(async (tx) => {
        await this.files.removeDesignReferences(tx, ids);
        await tx.designReference.updateMany({ where: { id: { in: ids } }, data: { pictureRemovedAt: this.clock.now() } });
      });
      removed += ids.length;
      this.logger.info({ event: DesignsEvent.picturesRemoved, count: ids.length }, "Design reference pictures removed");
      if (outOfTime()) return { removed, moreLeft: true };
    }
  }

  private picturesDue() {
    return { pictureRemovedAt: null, picture: { isNot: null }, request: { endedAt: { lte: daysAfter(this.clock.now(), -PICTURE_KEEP_DAYS) } } };
  }

  private async deliver(requestId: string, workspaceId: string, why: "switched" | "timer"): Promise<boolean> {
    const now = this.clock.now();
    const { count } = await this.prisma.designRequest.updateMany({ where: { id: requestId, status: "ready" }, data: { status: "delivered", statusSince: now, endedAt: now } });
    if (count === 0) return false;
    this.logger.info({ event: DesignsEvent.delivered, requestId, workspaceId, why }, "Design delivered");
    return true;
  }
}
