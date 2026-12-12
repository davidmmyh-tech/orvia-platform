import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse, ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { AccountAccess, CurrentMember, DuringDeletion, type Membership, WhenSuspended } from "../../../accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "../../../auth/auth.module";
import { PaymentDto, ReceiptDto, RefundRequestStateDto, RequestRefundDto } from "../../domain/billing.dto";
import { BillingRecords } from "../../domain/billing-records";
import { Refunds } from "../../domain/refunds";

/** The owner's payments, receipts and refund requests (subscriptions-and-payments.md, Payments). */
@ApiTags("billing")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId/payments")
export class PaymentsController {
  constructor(
    private readonly records: BillingRecords,
    private readonly refunds: Refunds,
  ) {}

  @Get()
  @AccountAccess("owner")
  @DuringDeletion()
  @ApiOperation({ operationId: "payments_list", summary: "The account's payments", description: "The owner only; also while suspended or being deleted. Charges and refunds, newest first; simulated ones are labelled." })
  @ApiDataListResponse(PaymentDto)
  list(@CurrentMember() caller: Membership): Promise<PaymentDto[]> {
    return this.records.payments(caller.accountId);
  }

  @Get(":paymentId")
  @AccountAccess("owner")
  @DuringDeletion()
  @ApiOperation({ operationId: "payments_get", summary: "One payment's receipt", description: "The owner only, with the region's VAT note." })
  @ApiDataResponse(ReceiptDto)
  get(@CurrentMember() caller: Membership, @Param("paymentId", ParseUUIDPipe) paymentId: string): Promise<ReceiptDto> {
    return this.records.receipt(caller.accountId, paymentId);
  }

  @Post(":paymentId/refund-request")
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({ operationId: "refunds_request", summary: "Ask for a refund", description: "The owner only, on a succeeded charge. Staff decide by hand; nothing is refunded by itself. The owner is emailed." })
  @ApiDataResponse(RefundRequestStateDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`reason`)" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`refund_request_open` (one open request per payment), `refund_too_large` (already fully refunded)." })
  request(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("paymentId", ParseUUIDPipe) paymentId: string, @Body() body: RequestRefundDto): Promise<RefundRequestStateDto> {
    return this.refunds.request(caller.accountId, user.id, paymentId, body.reason);
  }
}
