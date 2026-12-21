import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { staffActor } from "@/infra/audit/audit.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { DomainNumbersDto, OwnDomainDto, OwnDomains, StaffConnectDomainDto, StaffRemoveDomainDto } from "@/modules/core/sites/sites.module";

/** Stores' own domains, for staff (docs/features/sites/own-domains.md): the numbers, and doing for a merchant what they cannot do themselves. Staff admins. */
@ApiTags("store", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin; or `csrf_invalid`. Connecting: `own_domains_closed`, `own_domain_not_in_plan`." })
@StaffOnly("admin")
@Controller("stores")
export class OwnDomainsController {
  constructor(private readonly domains: OwnDomains) {}

  @Get("domain-numbers")
  @ApiOperation({ operationId: "stores_domainNumbers", summary: "Own domains across every store", description: "How many stand where, and the hostnames still to take off the service that routes them." })
  @ApiDataResponse(DomainNumbersDto)
  numbers(): Promise<DomainNumbersDto> {
    return this.domains.numbers();
  }

  @Get(":storeId/domain")
  @ApiOperation({ operationId: "stores_domain", summary: "A store's own domain", description: "The same as its merchant sees." })
  @ApiDataResponse(OwnDomainDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`" })
  read(@Param("storeId", ParseUUIDPipe) storeId: string): Promise<OwnDomainDto> {
    return this.domains.read({ id: storeId });
  }

  @Put(":storeId/domain")
  @ApiOperation({ operationId: "stores_connectDomain", summary: "Ask for a domain for a store", description: "What the merchant's own page does, for one who cannot. The merchant still adds the records. Audited with the reason." })
  @ApiDataResponse(OwnDomainDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`hostname`: `invalid`, `reserved`; `reason`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`own_domain_taken`, `store_not_set_up`" })
  connect(@CurrentStaff() staff: AuthenticatedStaff, @Param("storeId", ParseUUIDPipe) storeId: string, @Body() body: StaffConnectDomainDto): Promise<OwnDomainDto> {
    return this.domains.connect({ id: storeId }, body.hostname, staffActor(staff.id), body.reason);
  }

  @Post(":storeId/domain/check")
  @HttpCode(200)
  @ApiOperation({ operationId: "stores_checkDomain", summary: "Look at a store's domain now" })
  @ApiDataResponse(OwnDomainDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`, `not_found`: it has none." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`own_domain_check_failed`" })
  check(@Param("storeId", ParseUUIDPipe) storeId: string): Promise<OwnDomainDto> {
    return this.domains.check({ id: storeId });
  }

  @Post(":storeId/domain/remove")
  @HttpCode(200)
  @ApiOperation({ operationId: "stores_removeDomain", summary: "Take a store's own domain away", description: "The store is back at its Orvistra address at once, and whoever proves the domain may use it: how a domain held by the wrong account is freed. Audited with the reason." })
  @ApiDataResponse(OwnDomainDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`reason`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`" })
  remove(@CurrentStaff() staff: AuthenticatedStaff, @Param("storeId", ParseUUIDPipe) storeId: string, @Body() body: StaffRemoveDomainDto): Promise<OwnDomainDto> {
    return this.domains.release({ id: storeId }, staffActor(staff.id), body.reason);
  }
}
