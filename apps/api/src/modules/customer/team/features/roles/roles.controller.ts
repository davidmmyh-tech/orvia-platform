import { Body, Controller, Get, HttpCode, Param, ParseEnumPipe, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiQuery, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { AskRoleDto, ROLE_IDS, RoleChatDto, RoleChatExchangeDto, RoleChats, roleIdOf, RoleOutputsDto, TASK_STATUSES, Tasks, type TaskStatusName, Team } from "@/modules/core/team/team.module";

const refusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const notFound = "`not_found`: no such role, a campaign that is not this workspace's, or a workspace the caller cannot open.";

/**
 * Working with one role alone (docs/features/team-roles.md, Talking to a role): its conversation
 * and its work. Anyone who can open the workspace may ask and read.
 */
@ApiTags("team")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
@ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
@ApiParam({ name: "roleId", enum: ROLE_IDS })
@Controller("workspaces/:workspaceId/team/roles/:roleId")
export class RolesController {
  constructor(
    private readonly team: Team,
    private readonly chats: RoleChats,
    private readonly tasks: Tasks,
  ) {}

  @Get("chat")
  @WorkspaceAccess("member")
  @ApiQuery({ name: "campaignId", required: false, schema: { type: "string", format: "uuid" }, description: "The campaign the conversation is about. Left out: the general conversation." })
  @ApiOperation({ operationId: "roleChat_get", summary: "The conversation with a role", description: "One conversation per role and subject (general, or a campaign), shared by everyone in the workspace. Empty until someone asks." })
  @ApiDataResponse(RoleChatDto)
  async chat(@CurrentMember() caller: Membership, @Param("roleId") roleId: string, @Query("campaignId", new ParseUUIDPipe({ optional: true })) campaignId?: string): Promise<RoleChatDto> {
    await this.team.assertOpen();
    return this.chats.get(caller.workspaceId!, roleIdOf(roleId), campaignId ?? null);
  }

  @Post("chat")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "roleChat_ask",
    summary: "Ask a role",
    description: "The role answers as a specialist in its own craft, from the workspace's brief and, when a campaign is given, its goal and summary. The answer is an AI action, charged by what it cost. The question and the answer are saved together; when no answer comes, nothing is saved.",
  })
  @ApiDataResponse(RoleChatExchangeDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`role_not_hired` (the role was let go), `brief_incomplete` (the workspace is not prepared), `chat_reply_running` (one answer at a time per conversation)." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`: no AI provider is configured, staff have not set the AI prices, or the role gave no answer." })
  async ask(@CurrentMember() caller: Membership, @Param("roleId") roleId: string, @Body() body: AskRoleDto): Promise<RoleChatExchangeDto> {
    await this.team.assertOpen();
    return this.chats.ask(caller, roleIdOf(roleId), body.campaignId ?? null, body.content);
  }

  @Get("outputs")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "roleOutputs_list", summary: "A role's work", description: "The role's tasks across the workspace's campaigns, each with its latest draft once there is one: the ones to review first, then the latest changed. Cancelled tasks are left out. A picture is read through the files routes." })
  @ApiDataResponse(RoleOutputsDto)
  @ApiQuery({ name: "status", required: false, enum: TASK_STATUSES, enumName: "TaskStatus", description: "Only the tasks in this status, for example `in_review`: what waits for a person. Left out: every task but the cancelled ones." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `status` is not a task status." })
  async outputs(@CurrentMember() caller: Membership, @Param("roleId") roleId: string, @Query("status", new ParseEnumPipe(TASK_STATUSES, { optional: true })) status?: TaskStatusName): Promise<RoleOutputsDto> {
    await this.team.assertOpen();
    return this.tasks.ofRole(caller.workspaceId!, roleIdOf(roleId), status);
  }
}
