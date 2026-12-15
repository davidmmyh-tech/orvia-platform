import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { Team } from "./domain/team";

/** Public surface for other modules (they import only this file). */
export { roleIdOf, Team } from "./domain/team";
export { isRoleId, type Role, ROLE_IDS, type RoleId, type RoleOutput, ROLES } from "./domain/roles";
export { TeamDto, TeamRoleCountDto, TeamRoleDto } from "./domain/team.dto";
export { TeamEvent } from "./domain/team.events";
export { teamRules } from "./retention";

/**
 * The marketing team's roles and which of them a workspace hired (docs/features/team-roles.md).
 * It runs nothing itself: what gives work to a role imports it for the role's instructions.
 */
@Module({
  imports: [FlagsModule],
  providers: [Team],
  exports: [Team],
})
export class TeamModule {}
