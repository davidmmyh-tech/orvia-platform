import { Body, Controller, Delete, Get, HttpCode, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { userActor } from "@/infra/audit/audit.module";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ConnectDomainDto, OwnDomainDto, OwnDomains, Stores } from "@/modules/core/sites/sites.module";

const refusals = "`sites_closed` (flag `sites` off), `forbidden` (a member), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/** A store at its merchant's own domain (docs/features/sites/own-domains.md). Members see it; the owner and admins connect it and let it go. */
@ApiTags("store")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`, or `not_found`: no domain was asked for (a check)." })
@Controller("workspaces/:workspaceId/store/domain")
export class OwnDomainController {
  constructor(
    private readonly stores: Stores,
    private readonly domains: OwnDomains,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "store_domain", summary: "The store's own domain", description: "Whether one can be connected (the switch, and the account's plan), and the one asked for: where it stands, what is in the way, and the records to add." })
  @ApiDataResponse(OwnDomainDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`sites_closed`, or the workspace refusals." })
  async read(@CurrentMember() caller: Membership): Promise<OwnDomainDto> {
    await this.stores.assertOpen();
    return this.domains.read({ workspaceId: caller.workspaceId! });
  }

  @Put()
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "store_connectDomain",
    summary: "Ask for a domain",
    description: "Answers the two records to add at the domain company; they are looked for at once and then by themselves. A bare domain means its `www`. Another domain than the one before replaces it: the store is at its Orvistra address until the new one is live. Audited.",
  })
  @ApiDataResponse(OwnDomainDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `hostname` with rule `invalid` (not under a domain people can register) or `reserved` (Orvistra's own)." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`own_domain_taken`: another store has proved it. `store_not_set_up`." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`own_domains_closed\`, \`own_domain_not_in_plan\`; ${refusals}` })
  async connect(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: ConnectDomainDto): Promise<OwnDomainDto> {
    await this.stores.assertOpen();
    return this.domains.connect({ workspaceId: caller.workspaceId! }, body.hostname, userActor(user.id));
  }

  @Post("check")
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "store_checkDomain", summary: "Look at the domain now", description: "The same look the worker takes by itself. A domain that was stopped starts its days again. A second ask within seconds is answered with the last look." })
  @ApiDataResponse(OwnDomainDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`own_domains_closed\`, \`own_domain_not_in_plan\` (starting a stopped one again); ${refusals}` })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`own_domain_check_failed`: nothing could be asked now; it is looked at again by itself." })
  async check(@CurrentMember() caller: Membership): Promise<OwnDomainDto> {
    await this.stores.assertOpen();
    return this.domains.check({ workspaceId: caller.workspaceId! });
  }

  @Delete()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "store_removeDomain", summary: "Let the domain go", description: "The store is back at its Orvistra address at once. Open while the `own_domains` flag is off. Nothing happens when there is none. Audited." })
  @ApiDataResponse(OwnDomainDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<OwnDomainDto> {
    await this.stores.assertOpen();
    return this.domains.release({ workspaceId: caller.workspaceId! }, userActor(user.id));
  }
}
