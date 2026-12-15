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
 * A workspace's team (docs/features/team-roles.md). Every workspace starts with the whole team:
 * a role is hired unless someone let it go, and can be hired back. Hiring costs nothing and no
 * plan limits it; what a role's work costs is charged when it runs. Who may call what is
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
    const [rows, counts] = await Promise.all([
      this.prisma.teamRole.findMany({ where: { workspaceId }, select: { role: true, hired: true } }),
      this.prisma.campaignTask.groupBy({ by: ["role", "status"], where: { workspaceId, status: { in: ["in_review", "working", "queued", "changes_requested", "waiting", "failed"] } }, _count: { _all: true } }),
    ]);
    const letGo = new Set(rows.filter((row) => !row.hired).map((row) => row.role));
    const count = (role: string, ...statuses: string[]) => counts.filter((row) => row.role === role && statuses.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);
    // No row: on the team from the start.
    return ROLE_IDS.map((id) => ({
      id,
      hired: !letGo.has(id),
      tasks: { inReview: count(id, "in_review"), working: count(id, "working"), queued: count(id, "queued", "changes_requested"), waiting: count(id, "waiting"), failed: count(id, "failed") },
    }));
  }

  /** The roles a workspace hired, in the registry's order: who its work may be given to. */
  async hired(workspaceId: string): Promise<RoleId[]> {
    const rows = await this.prisma.teamRole.findMany({ where: { workspaceId, hired: false }, select: { role: true } });
    const letGo = new Set(rows.map((row) => row.role));
    return ROLE_IDS.filter((id) => !letGo.has(id));
  }

  /** Hires back a role that was let go. Hiring a role already on the team changes nothing. */
  async hire(accountId: string, workspaceId: string, userId: string, role: RoleId): Promise<void> {
    const { count } = await this.prisma.teamRole.updateMany({ where: { workspaceId, role, hired: false }, data: { hired: true, changedAt: this.clock.now(), changedById: userId } });
    if (count > 0) this.logger.info({ event: TeamEvent.roleHired, accountId, workspaceId, role }, "Role hired");
  }

  /** Letting go a role already let go changes nothing. */
  async letGo(accountId: string, workspaceId: string, userId: string, role: RoleId): Promise<void> {
    const change = { hired: false, changedAt: this.clock.now(), changedById: userId };
    const again = await this.prisma.teamRole.updateMany({ where: { workspaceId, role, hired: true }, data: change });
    const count = again.count || (await this.prisma.teamRole.createMany({ data: [{ workspaceId, role, ...change }], skipDuplicates: true })).count;
    if (count > 0) this.logger.info({ event: TeamEvent.roleLetGo, accountId, workspaceId, role }, "Role let go");
  }

  /** For staff: how many workspaces have anyone on the team, and how many have each role. */
  async numbers(): Promise<{ workspaces: number; withTeam: number; byRole: TeamRoleCountDto[] }> {
    const [workspaces, withoutTeam, counts] = await Promise.all([
      this.prisma.workspace.count(),
      this.prisma.teamRole.groupBy({ by: ["workspaceId"], where: { hired: false, role: { in: [...ROLE_IDS] } }, _count: { _all: true }, having: { role: { _count: { gte: ROLE_IDS.length } } } }),
      this.prisma.teamRole.groupBy({ by: ["role"], where: { hired: false }, _count: { _all: true } }),
    ]);
    // A role is on the team unless it was let go, so each number is every workspace less those that let it go.
    const letGo = new Map(counts.map((row) => [row.role, row._count._all]));
    return { workspaces, withTeam: workspaces - withoutTeam.length, byRole: ROLE_IDS.map((role) => ({ role, workspaces: workspaces - (letGo.get(role) ?? 0) })) };
  }
}
