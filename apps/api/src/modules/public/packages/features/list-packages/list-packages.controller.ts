/**
 * The packages on sale with their prices, for the landing and the dashboard (packages-and-prices.md).
 * Public.
 */
import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags, ApiTooManyRequestsResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Public } from "@/common/security/public";
import { Packages, PublicPackagesDto } from "@/modules/core/packages/packages.module";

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
      "Public: active packages in order at their current version (names, limits, every region's prices), and each region's VAT note. Read by the landing with the CMS content. Cached for a minute; a change clears it.",
  })
  @ApiDataResponse(PublicPackagesDto)
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  list(): Promise<PublicPackagesDto> {
    return this.packages.publicList();
  }
}
