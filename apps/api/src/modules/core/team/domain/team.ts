import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { isRoleId, ROLE_IDS, type RoleId } from "./roles";
import type { TeamRoleCountDto, TeamRoleDto } from "./team.dto";
import { TeamEvent } from "./team.events";

const closed = () => new AppException(ErrorCode.team_closed, HttpStatus.FORBIDDEN, "The team is off (flag agents)");
const noSuchRole = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such role");

/** A role id from a path, or `not_found`. */
export function roleIdOf(value: string): RoleId {
  if (!isRoleId(value)) throw noSuchRole();
  return value;
}

/**
 * A workspace's team (docs/features/team-roles.md): which roles it hired. Hiring costs nothing
 * and no plan limits it; what a role's work costs is charged when it runs. Who may call what is
 * the controllers' job.
 */
@Injectable()
export class Team {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Team.name);
  }

  /** The kill switch: off, the team's routes answer `team_closed`. Hired roles stay saved. */
  async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("agents"))) throw closed();
  }

  /** Every role, with whether the workspace hired it. */
  async roles(workspaceId: string): Promise<TeamRoleDto[]> {
    const rows = await this.prisma.teamRole.findMany({ where: { workspaceId }, select: { role: true, hiredAt: true, hiredBy: { select: { name: true } } } });
    const byRole = new Map(rows.map((row) => [row.role, row]));
    return ROLE_IDS.map((id) => {
      const row = byRole.get(id);
      return { id, hired: row !== undefined, hiredAt: row?.hiredAt ?? null, hiredByName: row?.hiredBy?.name ?? null };
    });
  }

  /** The roles a workspace hired, in the registry's order: who its work may be given to. */
  async hired(workspaceId: string): Promise<RoleId[]> {
    const rows = await this.prisma.teamRole.findMany({ where: { workspaceId }, select: { role: true } });
    const hired = new Set(rows.map((row) => row.role));
    return ROLE_IDS.filter((id) => hired.has(id));
  }

  /** Hiring a role already hired changes nothing: who hired it first stays. */
  async hire(accountId: string, workspaceId: string, userId: string, role: RoleId): Promise<void> {
    const { count } = await this.prisma.teamRole.createMany({ data: [{ workspaceId, role, hiredAt: this.clock.now(), hiredById: userId }], skipDuplicates: true });
    if (count > 0) this.logger.info({ event: TeamEvent.roleHired, accountId, workspaceId, role }, "Role hired");
  }

  /** Letting go a role not hired changes nothing. */
  async letGo(accountId: string, workspaceId: string, role: RoleId): Promise<void> {
    const { count } = await this.prisma.teamRole.deleteMany({ where: { workspaceId, role } });
    if (count > 0) this.logger.info({ event: TeamEvent.roleLetGo, accountId, workspaceId, role }, "Role let go");
  }

  /** For staff: how many workspaces hired anyone, and how many hired each role. */
  async numbers(): Promise<{ workspaces: number; withTeam: number; byRole: TeamRoleCountDto[] }> {
    const [workspaces, withTeam, counts] = await Promise.all([
      this.prisma.workspace.count(),
      this.prisma.workspace.count({ where: { teamRoles: { some: { role: { in: [...ROLE_IDS] } } } } }),
      this.prisma.teamRole.groupBy({ by: ["role"], _count: { _all: true } }),
    ]);
    const byRole = new Map(counts.map((row) => [row.role, row._count._all]));
    return { workspaces, withTeam, byRole: ROLE_IDS.map((role) => ({ role, workspaces: byRole.get(role) ?? 0 })) };
  }
}
