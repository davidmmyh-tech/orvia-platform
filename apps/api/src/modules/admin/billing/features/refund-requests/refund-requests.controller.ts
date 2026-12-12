import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse, ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { ApproveRefundDto, RefundRequestDetailDto, RefundRequestSummaryDto, Refunds, RefuseRefundDto } from "../../../../customer/billing/billing.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";

/** Owners' refund requests, decided by hand (subscriptions-and-payments.md, Refunds). Staff admins. */
@ApiTags("billing", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin." })
@StaffOnly("admin")
@Controller("refund-requests")
export class RefundRequestsController {
  constructor(private readonly refunds: Refunds) {}

  @Get()
  @ApiOperation({ operationId: "refundRequests_list", summary: "Refund requests", description: "Waiting ones first, oldest first; then the last 200 decided." })
  @ApiDataListResponse(RefundRequestSummaryDto)
  list(): Promise<RefundRequestSummaryDto[]> {
    return this.refunds.list();
  }

  @Get(":requestId")
  @ApiOperation({ operationId: "refundRequests_get", summary: "One refund request", description: "With the payment, the period it bought and how much of it has passed, and what is left to refund." })
  @ApiDataResponse(RefundRequestDetailDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  get(@Param("requestId", ParseUUIDPipe) requestId: string): Promise<RefundRequestDetailDto> {
    return this.refunds.get(requestId);
  }

  @Post(":requestId/approve")
  @HttpCode(200)
  @ApiOperation({
    operationId: "refundRequests_approve",
    summary: "Refund",
    description: "Refunds the amount staff typed through the provider that took the payment, as a new payment row, and cancels the subscription it paid for at once. The owner is emailed. Recorded as `refund_request.approved`.",
  })
  @ApiDataResponse(RefundRequestDetailDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`amount`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`refund_too_large`, `conflict` (already decided)." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`payments_unavailable`: the provider that took it is off or down. Nothing changed; try again." })
  approve(@CurrentStaff() staff: AuthenticatedStaff, @Param("requestId", ParseUUIDPipe) requestId: string, @Body() body: ApproveRefundDto): Promise<RefundRequestDetailDto> {
    return this.refunds.approve(requestId, staff.id, body.amount);
  }

  @Post(":requestId/refuse")
  @HttpCode(200)
  @ApiOperation({ operationId: "refundRequests_refuse", summary: "Refuse", description: "Nothing is refunded and the subscription is unchanged. The owner is emailed, without staff's reason. Recorded as `refund_request.refused`." })
  @ApiDataResponse(RefundRequestDetailDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`reason`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: already decided." })
  refuse(@CurrentStaff() staff: AuthenticatedStaff, @Param("requestId", ParseUUIDPipe) requestId: string, @Body() body: RefuseRefundDto): Promise<RefundRequestDetailDto> {
    return this.refunds.refuse(requestId, staff.id, body.reason);
  }
}
