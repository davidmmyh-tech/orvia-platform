/** The dashboard's routes for a workspace's own skills (docs/features/skills.md). */
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { SaveSkillDto, SKILL_ROLES, SkillDto, Skills, SKILLS_MAX, SkillsDto, Team } from "@/modules/core/team/team.module";

const CHANGE_REFUSALS = "`forbidden` (a member: only the owner and admins change skills), `team_closed` (flag `agents` off), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";
const PROBLEMS = "`validation_failed`: details name the field and the rule: `name`, `text` (`required`, `too_long`), `roles` (`unknown`).";

/**
 * A workspace's own skills (docs/features/skills.md): what its people wrote about how their work
 * should be written and look, told to the roles they chose after the team's own craft. Anyone who
 * can open the workspace reads them; the account's owner and admins add, change and remove them.
 */
@ApiTags("team")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/team/skills")
export class SkillsController {
  constructor(
    private readonly team: Team,
    private readonly skills: Skills,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "skills_list", summary: "The workspace's own skills", description: "Every skill, oldest first (the order the roles are told them in), the most a workspace keeps, the roles a skill can be for, and whether the caller may change them." })
  @ApiDataResponse(SkillsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`." })
  async list(@CurrentMember() caller: Membership): Promise<SkillsDto> {
    await this.team.assertOpen();
    return { skills: await this.skills.list(caller.workspaceId!), max: SKILLS_MAX, forRoles: [...SKILL_ROLES], canEdit: manages(caller.role) };
  }

  @Post()
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "skills_add",
    summary: "Add a skill",
    description:
      "From the next piece of work on, the roles it names (every role when it names none) are told it after the team's own craft and the brief: it stands over what they were told about style, tone, wording, structure and design, and never over how the team works (the shape of an answer, what may be made, a product's photos, faces, facts, what is put on a piece). Work already made is not made again. Writes the audit event `workspace.skill_added` with the skill's id, its roles and whether it is on, never its name or words.",
  })
  @ApiDataResponse(SkillDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: PROBLEMS })
  @ApiForbiddenResponse({ type: ErrorResponse, description: CHANGE_REFUSALS })
  @ApiConflictResponse({ type: ErrorResponse, description: "`skills_full`: the workspace already keeps the most skills it may." })
  async add(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveSkillDto): Promise<SkillDto> {
    await this.team.assertOpen();
    return this.skills.add(caller.workspaceId!, user.id, body);
  }

  @Put(":skillId")
  @WorkspaceAccess("admin")
  @ApiParam({ name: "skillId", format: "uuid" })
  @ApiOperation({
    operationId: "skills_change",
    summary: "Change a skill",
    description: "Replaces it whole: its name, its words, the roles it is for and whether it is on. Switched off, it is kept and told to nobody. Writes the audit event `workspace.skill_changed` with its roles and switch before and after and whether its words changed, never the words.",
  })
  @ApiDataResponse(SkillDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: PROBLEMS })
  @ApiForbiddenResponse({ type: ErrorResponse, description: CHANGE_REFUSALS })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`skill_not_found`: no such skill in this workspace. `not_found`: a workspace the caller cannot open." })
  async change(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("skillId", ParseUUIDPipe) skillId: string, @Body() body: SaveSkillDto): Promise<SkillDto> {
    await this.team.assertOpen();
    return this.skills.change(caller.workspaceId!, user.id, skillId, body);
  }

  @Delete(":skillId")
  @WorkspaceAccess("admin")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam({ name: "skillId", format: "uuid" })
  @ApiOperation({ operationId: "skills_remove", summary: "Remove a skill", description: "Gone for good; the roles are no longer told it. Writes the audit event `workspace.skill_removed`." })
  @ApiNoContentResponse({ description: "Removed." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: CHANGE_REFUSALS })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`skill_not_found`: no such skill in this workspace. `not_found`: a workspace the caller cannot open." })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("skillId", ParseUUIDPipe) skillId: string): Promise<void> {
    await this.team.assertOpen();
    await this.skills.remove(caller.workspaceId!, user.id, skillId);
  }
}
