/** The account's owner and admins list, send, resend and revoke invites (members-and-workspaces.md). */
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse, ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { AccountAccess, CurrentMember, type Membership } from "@/modules/core/accounts/accounts.module";
import { CreateInviteDto, InviteDto } from "./invites.dto";
import { InvitesService } from "./invites.service";

const HOUR = 60 * 60 * 1000;

@ApiTags("invites")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId/invites")
export class InvitesController {
  constructor(private readonly service: InvitesService) {}

  @Get()
  @AccountAccess("admin")
  @ApiOperation({ operationId: "invites_list", summary: "List open invites", description: "Not yet accepted, revoked or expired. Newest first." })
  @ApiDataListResponse(InviteDto, { description: "Open invites." })
  list(@CurrentMember() caller: Membership): Promise<InviteDto[]> {
    return this.service.list(caller.accountId);
  }

  @Post()
  @AccountAccess("admin")
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @ApiOperation({
    operationId: "invites_create",
    summary: "Invite someone by email",
    description: "Emails a link that works 7 days. Replaces an open invite for the same email. Off with the `customer_invites` flag.",
  })
  @ApiDataResponse(InviteDto, { status: HttpStatus.CREATED, description: "Invited." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`email`, `workspaceIds`)" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`already_member`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`invites_closed`, `limit_reached` (details: `users` and `max`), `plan_required` (the limit is reached and the account has no plan), `forbidden` or `csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`: 3 invite emails an hour to one address, 30 invites an hour per IP." })
  create(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: CreateInviteDto): Promise<InviteDto> {
    return this.service.create(caller, user, body.email, body.workspaceIds);
  }

  @Post(":inviteId/resend")
  @HttpCode(200)
  @AccountAccess("admin")
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @ApiOperation({ operationId: "invites_resend", summary: "Send an invite again", description: "A new link and 7 more days; the old link stops working." })
  @ApiDataResponse(InviteDto, { description: "Sent again." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`invites_closed`, `forbidden` or `csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  resend(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("inviteId") inviteId: string): Promise<InviteDto> {
    return this.service.resend(caller, user, inviteId);
  }

  @Delete(":inviteId")
  @HttpCode(204)
  @AccountAccess("admin")
  @ApiOperation({ operationId: "invites_revoke", summary: "Revoke an invite", description: "Its link stops working." })
  @ApiNoContentResponse({ description: "Revoked." })
  async revoke(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("inviteId") inviteId: string): Promise<void> {
    await this.service.revoke(caller, user.id, inviteId);
  }
}
