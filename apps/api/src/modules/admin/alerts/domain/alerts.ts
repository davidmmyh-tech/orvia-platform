import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import type { StaffAlert } from "../../../../generated/prisma/client";
import { AlertEvent } from "../../../../infra/alerts/alerts.module";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../infra/audit/audit.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";

const LIST_LIMIT = 50;

/** The admin's side of staff alerts (docs/features/staff-alerts.md): the open ones, and dismissing one. */
@Injectable()
export class Alerts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Alerts.name);
  }

  open(): Promise<StaffAlert[]> {
    return this.prisma.staffAlert.findMany({ where: { dismissedAt: null }, orderBy: [{ raisedAt: "desc" }, { id: "desc" }], take: LIST_LIMIT });
  }

  /** Dismissing twice is the same as once: the second answers 204 and writes nothing. */
  async dismiss(alertId: string, actorId: string): Promise<void> {
    const dismissed = await this.prisma.$transaction(async (tx) => {
      const row = await tx.staffAlert.findUnique({ where: { id: alertId } });
      if (!row) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such alert");
      if (row.dismissedAt) return null;
      await tx.staffAlert.update({ where: { id: alertId }, data: { dismissedAt: this.clock.now(), dismissedById: actorId } });
      await this.audit.record({ actor: staffActor(actorId), action: AuditAction.alertDismissed, target: { type: AuditTarget.staffAlert, id: alertId }, after: { kind: row.kind, key: row.key } }, tx);
      return row;
    });
    if (dismissed) this.logger.info({ event: AlertEvent.dismissed, alertId, kind: dismissed.kind, actorId }, "Staff alert dismissed");
  }
}
