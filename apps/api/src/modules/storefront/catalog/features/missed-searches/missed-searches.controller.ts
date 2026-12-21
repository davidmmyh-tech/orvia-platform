/** Counting a search that found nothing, for the stores app (docs/features/commerce/sales.md). */
import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import { ApiBadRequestResponse, ApiHeader, ApiNoContentResponse, ApiOperation, ApiSecurity, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { INTERNAL_KEY_SCHEME, STORE_ID_HEADER } from "@/common/security/internal-key";
import { CountMissedSearchDto, MissedSearches, SEARCHES_PER_MINUTE } from "@/modules/core/commerce/commerce.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";
import { CurrentStore } from "@/modules/storefront/access/access.module";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
@Controller("storefront/missed-searches")
export class MissedSearchesController {
  constructor(private readonly searches: MissedSearches) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: SEARCHES_PER_MINUTE, ttl: 60_000 } })
  @ApiOperation({
    operationId: "storefront_countMissedSearch",
    summary: "Count a search that found nothing",
    description: "The sites app only, after a person's search in a public store found nothing (not a robot, not a preview). The words and how many times a day are kept, never who searched. Words that may name a person (a phone, an email, a long line) are not kept, and the answer does not say so.",
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async count(@CurrentStore() scope: StoreScope, @Req() request: Request, @Body() body: CountMissedSearchDto): Promise<void> {
    await this.searches.count(scope.storeId, body.words, request.storefront?.shopperIp ?? null);
  }
}
