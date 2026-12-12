import { Controller, Get, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { AdminPaymentsPageDto, BillingOverviewDto, BillingRecords } from "../../../../customer/billing/billing.module";
import { StaffOnly } from "../../../auth/auth.module";
import { PaymentsQueryDto } from "../../domain/payments-query.dto";

const PAGE_SIZE = 50;

/** Every payment, and billing's numbers (subscriptions-and-payments.md, Admin controls). Staff admins. */
@ApiTags("billing", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin." })
@StaffOnly("admin")
@Controller()
export class AdminPaymentsController {
  constructor(private readonly records: BillingRecords) {}

  @Get("payments")
  @ApiOperation({ operationId: "adminPayments_list", summary: "Payments", description: "Charges and refunds of every account, newest first, 50 a page, filtered by provider, slot, status or kind. Simulated ones are labelled." })
  @ApiDataResponse(AdminPaymentsPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  list(@Query() query: PaymentsQueryDto): Promise<AdminPaymentsPageDto> {
    return this.records.adminPayments({ provider: query.provider, slot: query.slot, status: query.status, kind: query.kind, page: query.page ?? 1, pageSize: PAGE_SIZE });
  }

  @Get("billing/overview")
  @ApiOperation({ operationId: "billingOverview_get", summary: "Billing numbers", description: "Per day for 30 days, and now: subscriptions, payments per slot, refunds, revenue per currency (never one sum), stuck payments and the jobs' last runs." })
  @ApiDataResponse(BillingOverviewDto)
  overview(): Promise<BillingOverviewDto> {
    return this.records.overview();
  }
}
