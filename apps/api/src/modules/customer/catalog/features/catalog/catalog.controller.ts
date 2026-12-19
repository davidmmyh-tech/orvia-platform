import { Body, Controller, Get, Put, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { CatalogDto, Catalogs, SaveCatalogDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals, writeRefusals } from "../../shared/refusals";
import { CatalogChangedInterceptor } from "../../shared/catalog-changed.interceptor";

/**
 * A store's catalog as a whole (docs/features/commerce/catalog.md): its currency, its low-stock
 * number and its language rule for products. Anyone in the workspace reads them; the owner and
 * admins change them.
 */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
@UseInterceptors(CatalogChangedInterceptor)
@Controller("workspaces/:workspaceId/catalog")
export class CatalogController {
  constructor(
    private readonly catalogs: Catalogs,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_get", summary: "The catalog's settings", description: "The store's one currency (null until chosen), its low-stock number, whether a product is written in every language of the store, and how many products it has." })
  @ApiDataResponse(CatalogDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership): Promise<CatalogDto> {
    await this.stores.assertOpen();
    return { ...(await this.catalogs.get(caller.workspaceId!)), canManage: manages(caller.role) };
  }

  @Put()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "catalog_save", summary: "Change the catalog's settings", description: "A field left out stays. The currency is fixed once a product has a price. Writes an audit event." })
  @ApiDataResponse(CatalogDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `currency` (`unknown`, or `fixed` once a product has a price), `lowStock` or `textInAll`." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`forbidden\` (a member: only the owner and admins), ${writeRefusals}` })
  async save(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveCatalogDto): Promise<CatalogDto> {
    await this.stores.assertOpen();
    return { ...(await this.catalogs.save(caller.workspaceId!, body, user.id)), canManage: true };
  }
}
