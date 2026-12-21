/** A store's custom pages, for the stores app to draw (docs/features/sites/custom-pages.md). */
import { Controller, Get, NotFoundException, Param, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiHeader, ApiNotFoundResponse, ApiOperation, ApiPropertyOptional, ApiSecurity, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { IsIn, IsOptional } from "class-validator";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { INTERNAL_KEY_SCHEME, STORE_ID_HEADER } from "@/common/security/internal-key";
import { PublicPageDto, PublicPages, PublicPagesDto } from "@/modules/core/pages/pages.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";
import { CurrentStore } from "@/modules/storefront/access/access.module";

export class PublicPageQueryDto {
  @ApiPropertyOptional({ enum: ["draft"], description: "`draft`: the page as it is being written, public or not. For a preview only." })
  @IsOptional()
  @IsIn(["draft"])
  show?: "draft";
}

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
@Controller("storefront/pages")
export class PublicPagesController {
  constructor(private readonly pages: PublicPages) {}

  @Get()
  @ApiOperation({ operationId: "storefront_pages", summary: "The request's store's public custom pages", description: "The sites app only, for the store's menu and its sitemap. None while the `site_pages` flag is off." })
  @ApiDataResponse(PublicPagesDto)
  list(@CurrentStore() scope: StoreScope): Promise<PublicPagesDto> {
    return this.pages.list(scope);
  }

  @Get(":slug")
  @ApiOperation({ operationId: "storefront_page", summary: "One custom page, with what its live blocks show now", description: "The sites app only. A product, a price or a discount is read for each answer, never stored in the page." })
  @ApiDataResponse(PublicPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`show`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the store shows no such page." })
  async get(@CurrentStore() scope: StoreScope, @Param("slug") slug: string, @Query() query: PublicPageQueryDto): Promise<PublicPageDto> {
    const page = await this.pages.page(scope, slug, query.show === "draft");
    if (!page) throw new NotFoundException();
    return page;
  }
}
