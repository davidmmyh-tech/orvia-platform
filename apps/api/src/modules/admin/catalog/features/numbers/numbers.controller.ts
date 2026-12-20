import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { CatalogNumbersDto, Catalogs, CheckoutNumbersDto, DraftNumbersDto, OnlinePaymentNumbersDto, OnlinePayments, Orders, ProductDrafts } from "@/modules/core/commerce/commerce.module";

/** The catalog across every store, for staff (docs/features/commerce/catalog.md). Counts only: no product is read here. Staff admins. */
@ApiTags("catalog", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin." })
@StaffOnly("admin")
@Controller("catalog")
export class CatalogNumbersController {
  constructor(
    private readonly catalogs: Catalogs,
    private readonly drafts: ProductDrafts,
    private readonly orders: Orders,
    private readonly payments: OnlinePayments,
  ) {}

  @Get("numbers")
  @ApiOperation({ operationId: "catalog_numbers", summary: "Numbers across every store's catalog", description: "Stores with products, products and how many are on a store or archived, variants, and variants on a store with none left to sell." })
  @ApiDataResponse(CatalogNumbersDto)
  numbers(): Promise<CatalogNumbersDto> {
    return this.catalogs.numbers();
  }

  @Get("drafts/numbers")
  @ApiOperation({ operationId: "catalog_draftNumbers", summary: "The Store manager's runs across every store", description: "Runs in the last 30 days that made a draft and that made none, runs going now, and drafts waiting for a person's answer." })
  @ApiDataResponse(DraftNumbersDto)
  draftNumbers(): Promise<DraftNumbersDto> {
    return this.drafts.numbers();
  }

  @Get("checkout/numbers")
  @ApiOperation({ operationId: "catalog_checkoutNumbers", summary: "Carts and orders across every store", description: "Stores with a shipping way, carts with something in them, and orders placed in the last 7 days (and through chat). Counts only: no order is read here." })
  @ApiDataResponse(CheckoutNumbersDto)
  checkoutNumbers(): Promise<CheckoutNumbersDto> {
    return this.orders.numbers();
  }

  @Get("payments/numbers")
  @ApiOperation({ operationId: "catalog_paymentNumbers", summary: "Online payments across every store", description: "Stores with their own gateway connected and how many are stopped, orders waiting for their payment, the last 7 days' payments by how they ended, and gateway messages that did not match what was asked. Counts only: no key, no order." })
  @ApiDataResponse(OnlinePaymentNumbersDto)
  paymentNumbers(): Promise<OnlinePaymentNumbersDto> {
    return this.payments.numbers();
  }
}
