import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse, ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { Categories, CategoryDto, OrderCategoriesDto, SaveCategoryDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals, writeRefusals } from "../../shared/refusals";
import { CatalogChangedInterceptor } from "../../shared/catalog-changed.interceptor";

const badCategory = "`validation_failed`: details name `name` (`required`: in at least one language; `too_many`: the store has 100) or `slug` (`invalid`, `taken`).";

/** A store's categories in the dashboard (docs/features/commerce/catalog.md): one flat list, in the merchant's order. */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
@UseInterceptors(CatalogChangedInterceptor)
@Controller("workspaces/:workspaceId/catalog/categories")
export class CategoriesController {
  constructor(
    private readonly categories: Categories,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_listCategories", summary: "The store's categories", description: "In the merchant's order, each with how many products it has." })
  @ApiDataListResponse(CategoryDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async list(@CurrentMember() caller: Membership): Promise<CategoryDto[]> {
    await this.stores.assertOpen();
    return this.categories.list(caller.workspaceId!);
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_createCategory", summary: "Add a category", description: "Last in the list, on an address made from its name unless one is given." })
  @ApiDataResponse(CategoryDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: badCategory })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async create(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveCategoryDto): Promise<CategoryDto> {
    await this.stores.assertOpen();
    return this.categories.create(caller.workspaceId!, body, user.id);
  }

  @Put("order")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_orderCategories", summary: "Put the categories in a new order", description: "Every category of the store, once." })
  @ApiDataListResponse(CategoryDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `ids` (`every_category_once`)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async order(@CurrentMember() caller: Membership, @Body() body: OrderCategoriesDto): Promise<CategoryDto[]> {
    await this.stores.assertOpen();
    return this.categories.order(caller.workspaceId!, body);
  }

  @Patch(":categoryId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_updateCategory", summary: "Rename a category or change its address", description: "A language left out of the name keeps its text." })
  @ApiDataResponse(CategoryDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: badCategory })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such category in this workspace's store." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async update(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("categoryId", ParseUUIDPipe) categoryId: string, @Body() body: SaveCategoryDto): Promise<CategoryDto> {
    await this.stores.assertOpen();
    return this.categories.update(caller.workspaceId!, categoryId, body, user.id);
  }

  @Delete(":categoryId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_deleteCategory", summary: "Delete a category", description: "Its products stay, in their other categories or in none." })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such category in this workspace's store." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("categoryId", ParseUUIDPipe) categoryId: string): Promise<void> {
    await this.stores.assertOpen();
    await this.categories.remove(caller.workspaceId!, categoryId, user.id);
  }
}
