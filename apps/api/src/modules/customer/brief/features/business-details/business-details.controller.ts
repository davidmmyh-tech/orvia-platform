import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { BusinessDetails, BusinessDetailsDto, SaveBusinessDetailsDto } from "@/modules/core/brief/brief.module";

/**
 * A workspace's business details (docs/features/business-details.md): how the business is reached
 * and where it is. Anyone who can open the workspace reads them, the address too while it is
 * private; the account's owner and admins change them.
 */
@ApiTags("business-details")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/business-details")
export class BusinessDetailsController {
  constructor(private readonly details: BusinessDetails) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "businessDetails_get", summary: "The workspace's business details", description: "The phone, WhatsApp number, email, address and hours as typed, whether the address is shown to shoppers, and whether the caller may change them. Everything is null until first saved." })
  @ApiDataResponse(BusinessDetailsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "The workspace refusals: `account_pending_deletion`, `account_suspended`." })
  async get(@CurrentMember() caller: Membership): Promise<BusinessDetailsDto> {
    return { ...(await this.details.get(caller.workspaceId!)), canEdit: manages(caller.role) };
  }

  @Put()
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "businessDetails_save",
    summary: "Save the workspace's business details",
    description:
      "Replaces them whole: a value left out or empty is cleared. The phone, the WhatsApp number and the email are public once saved (the store's pages, what the team puts on a piece, the brief the team reads). The address is private until `showAddress` is on; off, nothing of it is shown anywhere. Writes the audit event `workspace.business_details_changed` with the names of what changed, never a value.",
  })
  @ApiDataResponse(BusinessDetailsDto)
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description:
      "`validation_failed`: details name the field and the rule: `phone`, `whatsapp`, `email` (`invalid`); `address.governorate`, `address.area`, `address.areaText`, `address.street` (`required`, `unknown`, `too_long`); `address.landmark` (`too_long`); `address.mapsLink` (`not_a_map`: not an https link to a known map service); `hours` (`invalid`); `showAddress` (`needs_address`).",
  })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (a member: only the owner and admins change them), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`." })
  async save(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveBusinessDetailsDto): Promise<BusinessDetailsDto> {
    await this.details.save(caller.workspaceId!, user.id, body);
    return this.get(caller);
  }
}
