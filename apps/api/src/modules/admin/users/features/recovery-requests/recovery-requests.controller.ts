import { Body, Controller, Delete, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import type { AccountRecoveryRequest, Prisma } from "../../../../../generated/prisma/client";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { AccountRecoveries, answersOf, approvableAt, RECOVERY_QUESTIONS } from "../../../../customer/recovery/recovery.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { CustomerAccounts } from "../../domain/customer-accounts";
import {
  ApproveRecoveryDto,
  LinkRecoveryDto,
  RecoveryRequestDto,
  RecoveryRequestPageDto,
  RecoveryRequestQueryDto,
  type RecoveryRequestSummaryDto,
  RejectRecoveryDto,
} from "../../domain/recovery-request.dto";

const PAGE = 25;
const iso = (date: Date | null) => (date ? date.toISOString() : null);

const summary = (row: AccountRecoveryRequest): RecoveryRequestSummaryDto => ({
  id: row.id,
  status: row.status,
  name: row.name,
  newEmail: row.newEmail,
  oldEmail: row.oldEmail,
  requestedAt: row.requestedAt.toISOString(),
  confirmedAt: iso(row.confirmedAt),
  accountId: row.accountId,
  approvableAt: row.status === "linked" && row.linkedAt ? approvableAt(row.linkedAt).toISOString() : null,
});

function decodeCursor(cursor: string): { at: Date; id: string } {
  const [at, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const date = new Date(at ?? "");
  if (!id || Number.isNaN(date.getTime())) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Invalid cursor");
  return { at: date, id };
}

/**
 * Lost owner recovery, the staff side (admin-views-bounces-and-recovery.md). Any staff member reads
 * requests beside the linked account's basic details; only admins link, approve and reject.
 */
@ApiTags("users", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("recovery-requests")
export class RecoveryRequestsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recoveries: AccountRecoveries,
    private readonly accounts: CustomerAccounts,
  ) {}

  @Get()
  @ApiOperation({ operationId: "recoveryRequests_list", summary: "Recovery requests", description: "Any staff member. Oldest first, 25 a page; by default those waiting for staff (waiting and linked)." })
  @ApiDataResponse(RecoveryRequestPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` or `bad_request` (invalid cursor)" })
  async list(@Query() query: RecoveryRequestQueryDto): Promise<RecoveryRequestPageDto> {
    await this.recoveries.expireStale();
    const filters: Prisma.AccountRecoveryRequestWhereInput[] = [query.status ? { status: query.status } : { status: { in: ["waiting", "linked"] } }];
    if (query.cursor) {
      const after = decodeCursor(query.cursor);
      filters.push({ OR: [{ requestedAt: { gt: after.at } }, { requestedAt: after.at, id: { gt: after.id } }] });
    }
    const rows = await this.prisma.accountRecoveryRequest.findMany({ where: { AND: filters }, orderBy: [{ requestedAt: "asc" }, { id: "asc" }], take: PAGE + 1 });
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);
    return { items: page.map(summary), nextCursor: rows.length > PAGE && last ? Buffer.from(`${last.requestedAt.toISOString()}|${last.id}`).toString("base64url") : null };
  }

  @Get(":requestId")
  @ApiOperation({ operationId: "recoveryRequests_get", summary: "One recovery request", description: "Any staff member. The answers as written, and the linked account's basic details." })
  @ApiDataResponse(RecoveryRequestDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async get(@Param("requestId", new ParseUUIDPipe()) requestId: string): Promise<RecoveryRequestDto> {
    await this.recoveries.expireStale();
    const row = await this.prisma.accountRecoveryRequest.findUnique({ where: { id: requestId } });
    if (!row) throw new NotFoundException("Recovery request not found");
    const staffIds = [row.linkedById, row.decidedById].filter((id): id is string => !!id);
    const staff = new Map((await this.prisma.staffUser.findMany({ where: { id: { in: staffIds } }, select: { id: true, displayName: true } })).map((s) => [s.id, s.displayName]));
    const account = row.accountId ? await this.accounts.detail(row.accountId).catch(() => null) : null;
    const answers = answersOf(row.answers);
    return {
      ...summary(row),
      locale: row.locale,
      answers: RECOVERY_QUESTIONS.map((question) => ({ question, answer: answers[question] })),
      linkedAt: iso(row.linkedAt),
      linkedBy: row.linkedById ? (staff.get(row.linkedById) ?? null) : null,
      linkedAutomatically: !!row.linkedAt && !row.linkedById,
      decidedAt: iso(row.decidedAt),
      decidedBy: row.decidedById ? (staff.get(row.decidedById) ?? null) : null,
      rejection: row.rejection,
      staffNote: row.staffNote,
      linkedThisWeek: row.accountId ? await this.recoveries.linkedThisWeek(row.accountId) : 0,
      account,
    };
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
