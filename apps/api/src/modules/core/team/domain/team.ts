import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { AutoApprovals } from "@/modules/core/ai/ai.module";
import { AUTO_APPROVE_ROLES, can, isRoleId, ROLE_IDS, type RoleId, ROLES } from "./roles";
import type { TeamRoleDto } from "./team.dto";

const closed = () => new AppException(ErrorCode.team_closed, HttpStatus.FORBIDDEN, "The team is off (flag agents)");
const noSuchRole = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such role");

/** A role id from a path, or `not_found`. */
export function roleIdOf(value: string): RoleId {
  if (!isRoleId(value)) throw noSuchRole();
  return value;
}

/**
 * A workspace's team (docs/features/team-roles.md). Every workspace has every role, and nothing
 * about that is stored or chosen; what a role's work costs is charged when it runs. Who may call
 * what is the controllers' job.
 */
@Injectable()
export class Team {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly autoApprovals: AutoApprovals,
  ) {}

  /** Switches a role's auto-approve (plan 15). Refused with `not_found` for a role that cannot have it. */
  async setAutoApprove(workspaceId: string, accountId: string, actorId: string, role: RoleId, on: boolean): Promise<TeamRoleDto> {
    if (!AUTO_APPROVE_ROLES.includes(role)) throw noSuchRole();
    await this.autoApprovals.set(workspaceId, accountId, actorId, role, on);
    return (await this.roles(workspaceId)).find((each) => each.id === role)!;
  }

  /** The kill switch: off, the team's routes answer `team_closed`. */
  async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("agents"))) throw closed();
  }

  /** The roles on the team page, with where their tasks are: every role but the one that leads the chat, whose place is the chat. */
  async roles(workspaceId: string): Promise<TeamRoleDto[]> {
    const counts = await this.prisma.campaignTask.groupBy({ by: ["role", "status"], where: { workspaceId, status: { in: ["in_review", "working", "queued", "changes_requested", "waiting", "failed"] } }, _count: { _all: true } });
    const auto = await this.autoApprovals.roles(workspaceId);
    const count = (role: string, ...statuses: string[]) => counts.filter((row) => row.role === role && statuses.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);
    return ROLE_IDS.filter((id) => !can(id, "lead_chat")).map((id) => ({
      id,
      team: ROLES[id].team,
      abilities: [...ROLES[id].abilities],
      autoApprove: AUTO_APPROVE_ROLES.includes(id) ? auto.has(id) : null,
      tasks: { inReview: count(id, "in_review"), working: count(id, "working"), queued: count(id, "queued", "changes_requested"), waiting: count(id, "waiting"), failed: count(id, "failed") },
    }));
  }
}
