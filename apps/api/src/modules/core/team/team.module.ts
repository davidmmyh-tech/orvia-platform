import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { AiModule } from "@/modules/core/ai/ai.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { Plans } from "./domain/plans";
import { Team } from "./domain/team";

/** Public surface for other modules (they import only this file). */
export { roleIdOf, Team } from "./domain/team";
export { isRoleId, type Role, ROLE_IDS, type RoleId, type RoleOutput, ROLES } from "./domain/roles";
export { TeamDto, TeamRoleCountDto, TeamRoleDto } from "./domain/team.dto";
export { TeamEvent } from "./domain/team.events";
export { PLAN_ACTION, Plans } from "./domain/plans";
export { EditPlanTaskDto, PlanDto, PlanTaskDto } from "./domain/plan.dto";
export { teamRules } from "./retention";

/**
 * The marketing team's roles and which of them a workspace hired (docs/features/team-roles.md).
 * A campaign's plan is here too (docs/features/plan-and-tasks.md): the Strategist's task list and its approval.
 */
@Module({
  imports: [FlagsModule, AiModule, BriefModule],
  providers: [Team, Plans],
  exports: [Team, Plans],
})
export class TeamModule {}
