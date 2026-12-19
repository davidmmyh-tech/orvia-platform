import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { AccountRecoveries } from "@/modules/core/recovery/recovery.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { RecoveryRequests } from "../../domain/recovery-requests";
import {
  ApproveRecoveryDto,
  LinkRecoveryDto,
  RecoveryRequestDto,
  RecoveryRequestPageDto,
  RecoveryRequestQueryDto,
  RejectRecoveryDto,
} from "../../domain/recovery-request.dto";

/**
 * Lost owner recovery, the staff side (admin-views-bounces-and-recovery.md). Any staff member reads
 * requests beside the linked account's basic details; only admins link, approve and reject.
 */
@ApiTags("users", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("recovery-requests")
export class RecoveryRequestsController {
  constructor(
    private readonly requests: RecoveryRequests,
    private readonly recoveries: AccountRecoveries,
  ) {}

  @Get()
  @ApiOperation({ operationId: "recoveryRequests_list", summary: "Recovery requests", description: "Any staff member. Oldest first, 25 a page; by default those waiting for staff (waiting and linked)." })
  @ApiDataResponse(RecoveryRequestPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` or `bad_request` (invalid cursor)" })
  list(@Query() query: RecoveryRequestQueryDto): Promise<RecoveryRequestPageDto> {
    return this.requests.page(query);
  }

  @Get(":requestId")
  @ApiOperation({ operationId: "recoveryRequests_get", summary: "One recovery request", description: "Any staff member. The answers as written, and the linked account's basic details." })
  @ApiDataResponse(RecoveryRequestDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  get(@Param("requestId", new ParseUUIDPipe()) requestId: string): Promise<RecoveryRequestDto> {
    return this.requests.detail(requestId);
  }

  @Put(":requestId/account")
  @HttpCode(HttpStatus.NO_CONTENT)
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "recoveryRequests_link",
    summary: "Link a request to an account",
    description: "Staff admins. Only a confirmed request (`waiting`), to an account not being deleted, at most 3 a week per account. Warns the owner's current address; approval opens 24 hours later.",
  })
  @ApiNoContentResponse({ description: "Linked." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such request or account." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`recovery_unconfirmed`, `recovery_limit` or `conflict` (not waiting)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors), `account_pending_deletion` or `csrf_invalid`" })
  link(@Param("requestId", new ParseUUIDPipe()) requestId: string, @Body() body: LinkRecoveryDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<void> {
    return this.recoveries.link(requestId, body.accountId, actor.id);
  }

  @Delete(":requestId/account")
  @HttpCode(HttpStatus.NO_CONTENT)
  @StaffOnly("admin")
  @ApiOperation({ operationId: "recoveryRequests_unlink", summary: "Unlink a request", description: "Staff admins, for a wrong link: back to `waiting`." })
  @ApiNoContentResponse({ description: "Unlinked." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: not linked." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  unlink(@Param("requestId", new ParseUUIDPipe()) requestId: string, @CurrentStaff() actor: AuthenticatedStaff): Promise<void> {
    return this.recoveries.unlink(requestId, actor.id);
  }

  @Post(":requestId/approve")
  @HttpCode(HttpStatus.NO_CONTENT)
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "recoveryRequests_approve",
    summary: "Approve a recovery request",
    description:
      "Staff admins, 24 hours after linking at the earliest. The owner's sign-in email becomes the new address, every session ends, and a set-password link (24 hours) goes there. Members and the old address are told. Recorded as `account_recovery.approved`.",
  })
  @ApiNoContentResponse({ description: "Approved." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: a note is required." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`recovery_cooldown` (details: `approvableAt`), `recovery_stale`, `email_taken` or `conflict` (not linked)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  approve(@Param("requestId", new ParseUUIDPipe()) requestId: string, @Body() body: ApproveRecoveryDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<void> {
    return this.recoveries.approve(requestId, actor.id, body.note);
  }

  @Post(":requestId/reject")
  @HttpCode(HttpStatus.NO_CONTENT)
  @StaffOnly("admin")
  @ApiOperation({ operationId: "recoveryRequests_reject", summary: "Reject a recovery request", description: "Staff admins. The person is told \"we could not verify your request\", never why. Recorded as `account_recovery.rejected`." })
  @ApiNoContentResponse({ description: "Rejected." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: not waiting or linked." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  reject(@Param("requestId", new ParseUUIDPipe()) requestId: string, @Body() body: RejectRecoveryDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<void> {
    return this.recoveries.reject(requestId, actor.id, body.reason, body.note ?? null);
  }
}
