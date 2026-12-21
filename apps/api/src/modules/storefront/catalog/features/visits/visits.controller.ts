/** Counting a store's visits, for the stores app (docs/features/commerce/sales.md). */
import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiHeader, ApiNoContentResponse, ApiOperation, ApiSecurity, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { INTERNAL_KEY_SCHEME, STORE_ID_HEADER, TOUCH_HEADER } from "@/common/security/internal-key";
import { CountVisitDto, StoreVisits } from "@/modules/core/commerce/commerce.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";
import { CurrentStore, TouchOf } from "@/modules/storefront/access/access.module";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@ApiHeader({ name: TOUCH_HEADER, required: false, description: "Where the visitor came from, from the store host's cookie: a tracked link's code or a search engine, and when. Never who." })
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
@Controller("storefront/visits")
export class VisitsController {
  constructor(private readonly visits: StoreVisits) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "storefront_countVisit",
    summary: "Count a page a visitor saw",
    description: "The sites app only, after it drew a public store's page for a person (not a robot, not a preview). Nothing about the visitor is sent or kept: only the kind of page, whether they came from outside the store, and the source they came by.",
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  async count(@CurrentStore() scope: StoreScope, @TouchOf() touch: string | undefined, @Body() body: CountVisitDto): Promise<void> {
    await this.visits.count(scope.storeId, body.page, body.entry, touch);
  }
}
