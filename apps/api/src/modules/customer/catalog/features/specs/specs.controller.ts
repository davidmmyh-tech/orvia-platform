import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse, ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { OrderSpecsDto, SaveSpecDto, SpecDto, Specs } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals, writeRefusals } from "../../shared/refusals";
import { CatalogChangedInterceptor } from "../../shared/catalog-changed.interceptor";

const badSpec =
  "`validation_failed`: details name `name` (`required`: in at least one language; `too_many`: the store has 30), `type` (`required` for a new spec; `fixed`: a spec keeps its type), `choices` (`empty`, `repeated`, `only_a_choice`), `choices.<n>` (`unknown`), `choices.<n>.label` (`required`) or `filterable` (`only_a_choice`).";
const noSpec = "`not_found`: no such spec in this workspace's store.";

/**
 * A store's specs in the dashboard (docs/features/commerce/catalog.md): the facts its products
 * can state, defined once per store. They never make a variant and never touch stock.
 */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
@UseInterceptors(CatalogChangedInterceptor)
@Controller("workspaces/:workspaceId/catalog/specs")
export class SpecsController {
  constructor(
    private readonly specs: Specs,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_listSpecs", summary: "The store's specs", description: "In the merchant's order: each a text, a number or a choice from a list." })
  @ApiDataListResponse(SpecDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async list(@CurrentMember() caller: Membership): Promise<SpecDto[]> {
    await this.stores.assertOpen();
    return this.specs.list(caller.workspaceId!);
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_createSpec", summary: "Add a spec", description: "Last in the list. Its type is chosen once." })
  @ApiDataResponse(SpecDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: badSpec })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async create(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveSpecDto): Promise<SpecDto> {
    await this.stores.assertOpen();
    return this.specs.create(caller.workspaceId!, body, user.id);
  }

  @Put("order")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_orderSpecs", summary: "Put the specs in a new order", description: "Every spec of the store, once." })
  @ApiDataListResponse(SpecDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `ids` (`every_spec_once`)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async order(@CurrentMember() caller: Membership, @Body() body: OrderSpecsDto): Promise<SpecDto[]> {
    await this.stores.assertOpen();
    return this.specs.order(caller.workspaceId!, body);
  }

  @Patch(":specId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_updateSpec", summary: "Change a spec's name, choices or whether shoppers can narrow by it", description: "A choice sent with its id keeps it, so products keep their value through a rename; one left out is removed." })
  @ApiDataResponse(SpecDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: badSpec })
  @ApiNotFoundResponse({ type: ErrorResponse, description: noSpec })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async update(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("specId", ParseUUIDPipe) specId: string, @Body() body: SaveSpecDto): Promise<SpecDto> {
    await this.stores.assertOpen();
    return this.specs.update(caller.workspaceId!, specId, body, user.id);
  }

  @Delete(":specId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_deleteSpec", summary: "Delete a spec", description: "No product is deleted: those that stated it no longer do." })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponse, description: noSpec })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("specId", ParseUUIDPipe) specId: string): Promise<void> {
    await this.stores.assertOpen();
    await this.specs.remove(caller.workspaceId!, specId, user.id);
  }
}
