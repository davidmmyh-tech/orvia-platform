import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseEnumPipe, ParseUUIDPipe, Post, Put, Query, Res } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiExtraModels, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse, getSchemaPath } from "@nestjs/swagger";
import type { Response } from "express";
import { ErrorCode } from "@/common/errors/error-codes";
import { ChatTextEventDto } from "@/modules/core/ai/ai.module";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { AskRoleDto, ROLE_IDS, RoleChatDto, RoleChatExchangeDto, RoleChatFailedEventDto, RoleChats, roleIdOf, RoleOutputsDto, SetAutoApproveDto, TASK_STATUSES, Tasks, type TaskStatusName, Team, TeamRoleDto } from "@/modules/core/team/team.module";

const refusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const notFound = "`not_found`: no such role, a campaign that is not this workspace's, or a workspace the caller cannot open.";

/**
 * Working with one role alone (docs/features/team-roles.md, Talking to a role): its conversation
 * and its work. Anyone who can open the workspace may ask and read.
 */
@ApiTags("team")
@ApiExtraModels(ChatTextEventDto, RoleChatExchangeDto, RoleChatFailedEventDto)
@ApiCookieAuth("orvistra_customer_session")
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

  @Put("auto-approve")
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "team_setAutoApprove",
    summary: "Approve a role's drafts as soon as they are ready",
    description:
      "The owner and admins. On: each draft the role makes is approved by the same approval a person makes, in the name of who switched it on, and marked as automatic. For the Social manager its posts go on the calendar and out at their time. For the Store manager a product is made as a draft, never published. Audited. The Product designer and the Team lead cannot have it (`not_found`).",
  })
  @ApiDataResponse(TeamRoleDto)
  async setAutoApprove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("roleId") roleId: string, @Body() body: SetAutoApproveDto): Promise<TeamRoleDto> {
    await this.team.assertOpen();
    return this.team.setAutoApprove(caller.workspaceId!, caller.accountId, user.id, roleIdOf(roleId), body.on);
  }

  @Get("chat")
  @WorkspaceAccess("member")
  @ApiQuery({ name: "campaignId", required: false, schema: { type: "string", format: "uuid" }, description: "The campaign the conversation is about. Left out: the general conversation." })
  @ApiOperation({ operationId: "roleChat_get", summary: "The conversation with a role", description: "One conversation per role and subject (general, or a campaign), shared by everyone in the workspace. Empty until someone asks." })
  @ApiDataResponse(RoleChatDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`talk_in_campaign_chat`: about a campaign, with the role that leads its chat. The conversation is the campaign's own chat." })
  async chat(@CurrentMember() caller: Membership, @Param("roleId") roleId: string, @Query("campaignId", new ParseUUIDPipe({ optional: true })) campaignId?: string): Promise<RoleChatDto> {
    await this.team.assertOpen();
    return this.chats.get(caller.workspaceId!, roleIdOf(roleId), campaignId ?? null);
  }

  @Post("chat")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "roleChat_ask",
    summary: "Ask a role, and stream its answer",
    description:
      "The role answers as a specialist in its own craft, from the workspace's brief and, when a campaign is given, its goal and summary. The answer is an AI action, charged by what it cost. " +
      "Server-sent events, as the campaign chat's reply: `text` events (`{ text }`, the answer as it is written), then one `done` event with the saved question and answer (`RoleChatExchangeDto`), or one `failed` event (`{ errorCode }`) when no answer came: nothing is saved then, and the question can be asked again. " +
      "Closing the connection stops the answer; nothing is saved. Refusals before the stream are JSON errors.",
  })
  @ApiOkResponse({
    description: "The stream. Each event's data is JSON.",
    content: { "text/event-stream": { schema: { oneOf: [{ $ref: getSchemaPath(ChatTextEventDto) }, { $ref: getSchemaPath(RoleChatExchangeDto) }, { $ref: getSchemaPath(RoleChatFailedEventDto) }] } } },
  })
  @ApiConflictResponse({ type: ErrorResponse, description: "`brief_incomplete` (the workspace is not prepared), `talk_in_campaign_chat` (about a campaign, to the role that leads its chat: the conversation is the campaign's own chat), `chat_reply_running` (one answer at a time per conversation)." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`: no AI provider is configured, or staff have not set the AI prices." })
  async ask(@CurrentMember() caller: Membership, @Param("roleId") roleId: string, @Body() body: AskRoleDto, @Res() res: Response): Promise<void> {
    await this.team.assertOpen();
    // Refusals throw here, before any byte is sent, and go out as JSON errors.
    const started = await this.chats.ask(caller, roleIdOf(roleId), body.campaignId ?? null, body.content);
    res.status(HttpStatus.OK);
    res.setHeader("content-type", "text/event-stream; charset=utf-8");
    res.setHeader("cache-control", "no-cache, no-transform");
    res.setHeader("x-accel-buffering", "no");
    res.flushHeaders();
    const stop = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) stop.abort();
    });
    const send = (event: string, data: unknown) => {
      if (!res.writableEnded && !res.destroyed) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const exchange = await started.run(stop.signal, (text) => send("text", { text }));
    if (exchange) send("done", exchange);
    else send("failed", { errorCode: ErrorCode.ai_unavailable } satisfies RoleChatFailedEventDto);
    res.end();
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
