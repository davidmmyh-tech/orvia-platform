/** A visitor reports the store they are looking at (docs/features/sites/abuse-controls.md). */
import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiHeader, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiSecurity, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { INTERNAL_KEY_SCHEME, STORE_ID_HEADER } from "@/common/security/internal-key";
import { CreateStoreReportDto, type StoreScope, StoreReports } from "@/modules/core/sites/sites.module";
import { CurrentStore } from "@/modules/storefront/access/access.module";

/** One visitor's reports about one store: enough to say it, too few to flood staff. */
const REPORTS_PER_HOUR = 5;

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@Controller("storefront/store/reports")
export class ReportStoreController {
  constructor(private readonly reports: StoreReports) {}

  @Post()
  @HttpCode(204)
  @Throttle({ default: { limit: REPORTS_PER_HOUR, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "storefront_reportStore",
    summary: "Report the request's store",
    description: "The sites app only, for a visitor. Goes to staff and never to the store. Limited per visitor and store (5 an hour). The answer says nothing about what happens next.",
  })
  @ApiNoContentResponse({ description: "Taken." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`reason`, `note`, `contactEmail`)" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`: no store has this id." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async report(@CurrentStore() scope: StoreScope, @Body() body: CreateStoreReportDto): Promise<void> {
    await this.reports.create(scope, body);
  }
}
