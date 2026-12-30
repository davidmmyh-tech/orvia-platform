import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Req } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse, ApiUnprocessableEntityResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { EditPlanDirectionDto, EditPlanTaskDto, DraftPlanDto, PlanDto, Plans, Tasks, Team } from "@/modules/core/team/team.module";

const refusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";
const notFound = "`not_found`: no such campaign in this workspace, no draft plan, or no such task in it.";

/**
 * A campaign's plan (docs/features/plan-and-tasks.md): the Team chat's task list, edited and
 * approved by a person before anything runs. Everyone who can open the workspace.
 */
@ApiTags("plan")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
@Controller("workspaces/:workspaceId/campaigns/:campaignId/plan")
export class PlanController {
  constructor(
    private readonly team: Team,
    private readonly plans: Plans,
    private readonly tasks: Tasks,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "plan_get", summary: "A campaign's plan", description: "Its tasks in order, whether it is a draft or approved, and whether the Team chat can be asked." })
  @ApiDataResponse(PlanDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  async get(@CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string): Promise<PlanDto> {
    await this.team.assertOpen();
    return this.plans.get(caller.workspaceId!, campaignId);
  }

  @Post()
  @HttpCode(200)
  @WorkspaceAccess("member")
  @Throttle({ default: { limit: 20, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "plan_draft",
    summary: "Ask the Team chat for a plan",
    description:
      "One AI action writes the campaign's direction and a task list from the brief, the campaign's goal, its working summary and its latest messages, for the roles that take a plan's work now, with a brief for each task that makes pictures, a video or a page (`PlanTaskDto.brief`); an answer that is not a valid plan is asked for once more. It replaces a draft plan; with a `note`, the draft as it is is changed by it. A direction the person wrote themselves (`plan_editDirection`) is kept. Nothing runs until the plan is approved. It uses credits, also when no valid plan comes back.",
  })
  @ApiDataResponse(PlanDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`plan_required\`, \`credits_exhausted\`, ${refusals}` })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: "`plan_approved`, `plan_running`, `brief_incomplete`." })
  @ApiUnprocessableEntityResponse({ type: ErrorResponse, description: "`plan_failed`: no valid plan came back." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`" })
  async draft(@Req() req: Request, @CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string, @Body() body: DraftPlanDto): Promise<PlanDto> {
    await this.team.assertOpen();
    // A closed connection stops the action; what was written until then is still charged.
    const abort = new AbortController();
    req.on("close", () => {
      if (!req.complete || req.destroyed) abort.abort();
    });
    return this.plans.draft(caller, user.id, campaignId, abort.signal, body.note?.trim() || null);
  }

  @Put("tasks/:taskId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "plan_editTask", summary: "Change what a task of a draft plan asks for, and what was decided for it", description: "`what` is always sent. With `brief`, what was decided for the task is replaced: the part of the task's own role (the Designer's `pictures`, the Videographer's `video`, the Web designer's `page`), read by the same rules as the Team chat's own. Once the plan is approved the brief is read-only." })
  @ApiDataResponse(PlanDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `what` empty or too long; a `brief` that is not the part of the task's role or holds nothing (`brief`, `role` or `isNotEmpty`); a storyboard with no scene or too many of a kind (`brief.video.scenes`), a picture scene that names no picture or a product scene with no photo (`brief.video.scenes.{n}.fileId` or `.photos`, `isNotEmpty`); a file that is not a picture of this workspace (`brief`, `exists`)." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: "`plan_approved`" })
  async editTask(@CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string, @Param("taskId", ParseUUIDPipe) taskId: string, @Body() body: EditPlanTaskDto): Promise<PlanDto> {
    await this.team.assertOpen();
    return this.plans.editTask(caller, campaignId, taskId, body.what, body.brief);
  }

  @Put("direction")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "plan_editDirection", summary: "Change the direction and the look of a draft plan's campaign", description: "`style` is the look every picture and video of the campaign is made in. The direction is given to every role that makes something for the campaign. One the person wrote is kept when the plan is asked for again; an empty one clears it, and the next plan writes one anew." })
  @ApiDataResponse(PlanDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: over 600 characters (`direction`, `maxLength`), or an unknown look (`style`, `isIn`)." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: "`plan_approved`" })
  async editDirection(@CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string, @Body() body: EditPlanDirectionDto): Promise<PlanDto> {
    await this.team.assertOpen();
    return this.plans.editDirection(caller, campaignId, body.direction, body.style);
  }

  @Delete("tasks/:taskId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "plan_removeTask", summary: "Remove a task from a draft plan", description: "A task that waited for it waits for nothing. Removing the last task removes the plan." })
  @ApiDataResponse(PlanDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: "`plan_approved`" })
  async removeTask(@CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string, @Param("taskId", ParseUUIDPipe) taskId: string): Promise<PlanDto> {
    await this.team.assertOpen();
    return this.plans.removeTask(caller, campaignId, taskId);
  }

  @Post("tasks/:taskId/retry")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "plan_retryTask", summary: "Run a failed task again", description: "The task goes back in the queue and its role tries again. What it uses is charged like the first time." })
  @ApiDataResponse(PlanDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: "`task_not_retryable`: the task did not fail." })
  async retryTask(@CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string, @Param("taskId", ParseUUIDPipe) taskId: string): Promise<PlanDto> {
    await this.team.assertOpen();
    await this.tasks.retry(caller.workspaceId!, campaignId, taskId);
    return this.plans.get(caller.workspaceId!, campaignId);
  }

  @Post("approve")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "plan_approve",
    summary: "Approve the plan",
    description: "Each task of the draft becomes a task of the campaign: `queued`, or `waiting` when it starts from another task's approved draft. The queued ones start running, one at a time per workspace. Approving an approved plan changes nothing.",
  })
  @ApiDataResponse(PlanDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  async approve(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string): Promise<PlanDto> {
    await this.team.assertOpen();
    return this.plans.approve(caller, user.id, campaignId);
  }
}
