import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiProperty, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { Team, TeamRoleCountDto } from "@/modules/core/team/team.module";

export class TeamNumbersDto {
  @ApiProperty({ description: "Every workspace.", example: 40 })
  workspaces: number;

  @ApiProperty({ description: "Workspaces that hired at least one role.", example: 22 })
  withTeam: number;

  @ApiProperty({ type: [TeamRoleCountDto], description: "Workspaces that hired each role, in the roles' order." })
  byRole: TeamRoleCountDto[];
}

/** Hiring's numbers for staff (docs/features/team-roles.md). Counts only. */
@ApiTags("team", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors)" })
@StaffOnly("admin")
@Controller("team-numbers")
export class TeamNumbersController {
  constructor(private readonly team: Team) {}

  @Get()
  @ApiOperation({ operationId: "teamNumbers_get", summary: "Team numbers", description: "Staff admins. How many workspaces hired a team, and how many hired each role." })
  @ApiDataResponse(TeamNumbersDto)
  get(): Promise<TeamNumbersDto> {
    return this.team.numbers();
  }
}
