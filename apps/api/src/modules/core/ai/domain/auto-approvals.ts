import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ChatEvent } from "./ai.events";

/** Egypt's offset from UTC now, in minutes: a post approved automatically is planned on Cairo's clock, as the store's. */
export function cairoOffsetMinutes(at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", timeZoneName: "shortOffset" }).formatToParts(at).find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const [, sign, hours, minutes] = /GMT([+-])?(\d+)?(?::(\d+))?/.exec(name) ?? [];
  const total = Number(hours ?? 0) * 60 + Number(minutes ?? 0);
  return sign === "-" ? -total : total;
}

/**
 * Auto-approve per role (docs/features/team-roles.md, Auto-approve): a role's drafts are approved
 * as soon as they are ready, by the same approval a person makes, in the name of who switched it
 * on. Which roles may have it is the team's to say (`AUTO_APPROVE_ROLES`); this keeps the switch.
 */
@Injectable()
export class AutoApprovals {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AutoApprovals.name);
  }

  /** The roles that approve by themselves in this workspace. */
  async roles(workspaceId: string): Promise<Set<string>> {
    const rows = await this.prisma.roleAutoApproval.findMany({ where: { workspaceId, enabledById: { not: null } }, select: { role: true } });
    return new Set(rows.map((row) => row.role));
  }

  /** In whose name the role's drafts are approved now; null when a person approves them. */
  async approver(workspaceId: string, role: string): Promise<string | null> {
    return (await this.prisma.roleAutoApproval.findUnique({ where: { workspaceId_role: { workspaceId, role } }, select: { enabledById: true } }))?.enabledById ?? null;
  }

  /** Switches it on or off. Audited, as it lets work go out unreviewed. */
  async set(workspaceId: string, accountId: string, actorId: string, role: string, on: boolean): Promise<void> {
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.roleAutoApproval.findUnique({ where: { workspaceId_role: { workspaceId, role } }, select: { enabledById: true } });
      const was = !!before?.enabledById;
      if (was === on) return;
      if (on) await tx.roleAutoApproval.upsert({ where: { workspaceId_role: { workspaceId, role } }, create: { workspaceId, role, enabledById: actorId, enabledAt: now }, update: { enabledById: actorId, enabledAt: now } });
      else await tx.roleAutoApproval.delete({ where: { workspaceId_role: { workspaceId, role } } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.roleAutoApproveChanged, target: { type: AuditTarget.workspace, id: workspaceId }, before: { role, on: was }, after: { role, on, accountId } }, tx);
      this.logger.info({ event: ChatEvent.autoApproveChanged, workspaceId, role, on, actorId }, "Auto-approve changed");
    });
  }
}
