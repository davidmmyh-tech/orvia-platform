import { Global, Module } from "@nestjs/common";
import { AuditLog } from "./audit-log";

export { AuditAction, AuditTarget } from "./audit-actions";
export { type AuditActor, type AuditEntry, type AuditFields, AuditLog, staffActor, systemActor, userActor } from "./audit-log";

/**
 * Writes audit events, for every module (docs/features/feature-flags-and-audit.md).
 * Reading them is the admin audit module's job (modules/admin/audit).
 */
@Global()
@Module({ providers: [AuditLog], exports: [AuditLog] })
export class AuditLogModule {}
