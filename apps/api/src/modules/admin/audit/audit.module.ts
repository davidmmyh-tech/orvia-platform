import { Module } from "@nestjs/common";
import { AuditEvents } from "./domain/audit-events";
import { ListAuditEventsController } from "./features/list-audit-events/list-audit-events.controller";

/** Public surface for other modules (they import only this file). */
export { AuditEventDto, toAuditEvent } from "./domain/audit-event.dto";
export { auditRules } from "./retention";

/**
 * The admin's read of audit events (docs/features/feature-flags-and-audit.md). Modules write
 * them through AuditLog (infra/audit), injected anywhere.
 */
@Module({ controllers: [ListAuditEventsController], providers: [AuditEvents] })
export class AuditModule {}
