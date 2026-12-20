import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ConnectGatewayDto, GatewayAccounts, PaymentSettingsDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals, writeRefusals } from "../../shared/refusals";

const adminOnly = `\`forbidden\` (a member: only the owner and admins)`;

/**
 * The store's own payment gateway, so shoppers can pay online (docs/features/commerce/online-payment.md).
 * The owner and admins only. The keys are tested with the gateway and kept sealed: no route ever answers them.
 */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
@Controller("workspaces/:workspaceId/catalog/payments")
export class PaymentsController {
  constructor(
    private readonly accounts: GatewayAccounts,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "catalog_getPayments", summary: "The store's gateway and the gateways it can connect", description: "Whether connecting is open, the gateways offered with the keys each asks for, and the one connected with the values of its fields that are not secret. Never a secret key." })
  @ApiDataResponse(PaymentSettingsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly}, ${readRefusals}` })
  async get(@CurrentMember() caller: Membership): Promise<PaymentSettingsDto> {
    await this.stores.assertOpen();
    return this.accounts.settings(caller.workspaceId!);
  }

  @Put()
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "catalog_connectGateway",
    summary: "Connect the store's gateway",
    description: "Tests the keys with the gateway, then keeps them sealed; checkout offers paying online at once. Connecting again replaces the account and starts it working again. Writes an audit event with the gateway's name only.",
  })
  @ApiDataResponse(PaymentSettingsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `gateway` (`not_offered`) or `keys` (`invalid`: a field missing, empty or unknown). `store_gateway_keys_refused`: the gateway's test call refused them." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly}, \`store_payments_closed\` (the flag \`store_payments\` is off, no gateway is offered, or keys cannot be sealed), ${writeRefusals}` })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`store_gateway_unavailable`: the gateway did not answer the test call. Nothing was saved." })
  async connect(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: ConnectGatewayDto): Promise<PaymentSettingsDto> {
    await this.stores.assertOpen();
    return this.accounts.connect(caller.workspaceId!, body, user.id);
  }

  @Delete()
  @WorkspaceAccess("admin")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "catalog_disconnectGateway", summary: "Disconnect the store's gateway", description: "Removes the account and its keys: checkout offers cash only. An order still waiting for its payment ends with its hold. Writes an audit event." })
  @ApiNoContentResponse({ description: "Disconnected, or none was connected." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly}, ${writeRefusals}` })
  async disconnect(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<void> {
    await this.stores.assertOpen();
    await this.accounts.disconnect(caller.workspaceId!, user.id);
  }
}
