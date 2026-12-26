/**
 * The packages on sale with their prices, for the landing and the dashboard (packages-and-prices.md).
 * Public.
 */
import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Public } from "@/common/security/public";
import { PackageQuoteDto, PackageQuoteQueryDto, Packages, PublicPackagesDto } from "@/modules/core/packages/packages.module";

@ApiTags("packages")
@Public()
@Controller("packages")
export class ListPackagesController {
  constructor(private readonly packages: Packages) {}

  @Get()
  // The landing reads this when its cache is refreshed; the limit only stops abuse.
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    operationId: "packages_listPublic",
    summary: "The packages on sale",
    description:
      "Public: active packages in order at their current version (names, limits, prices in EGP), and the VAT note. Read by the landing with the CMS content. Cached for a minute; a change clears it.",
  })
  @ApiDataResponse(PublicPackagesDto)
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  list(): Promise<PublicPackagesDto> {
    return this.packages.publicList();
  }

  @Get(":key/quote")
  // One landing server asks for every visitor's steps, and keeps each answer for a minute.
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({
    operationId: "packages_quote",
    summary: "What a package and its extras cost",
    description: "Public: a package on sale for one period, with the extra workspaces and blocks of extra monthly credits a visitor chose on its card, each part apart and the total. Nothing is reserved: the purchase is quoted again for its account (`subscriptions_quote`).",
  })
  @ApiDataResponse(PackageQuoteDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`package_unavailable`: not on sale, or not for that period; `line_unavailable`: an extra this package is not offered with." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  quote(@Param("key") key: string, @Query() query: PackageQuoteQueryDto): Promise<PackageQuoteDto> {
    return this.packages.publicQuote(key, query);
  }
}
