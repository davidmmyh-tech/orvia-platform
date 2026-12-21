import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { PageNumbersDto, PageRuns } from "@/modules/core/pages/pages.module";

/** Custom pages across every store, for staff (docs/features/sites/custom-pages.md). Counts only: no page is read here. Staff admins. */
@ApiTags("pages", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin." })
@StaffOnly("admin")
@Controller("store-pages")
export class PageNumbersController {
  constructor(private readonly runs: PageRuns) {}

  @Get("numbers")
  @ApiOperation({ operationId: "pages_numbers", summary: "Custom pages across every store", description: "Pages kept and public, the Web designer's runs in the last 30 days that wrote one and that did not, and runs going now." })
  @ApiDataResponse(PageNumbersDto)
  numbers(): Promise<PageNumbersDto> {
    return this.runs.numbers();
  }
}
