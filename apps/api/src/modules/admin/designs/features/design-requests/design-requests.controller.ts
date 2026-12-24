import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, Res, StreamableFile } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { AcceptDesignDto, DesignPictureQueryDto, DesignReviews, DesignSettingsDto, ListStaffDesignRequestsDto, ReleaseDesignDto, SetDesignPriceDto, StaffDesignRequestDto, StaffDesignRequestsDto, StaffReasonDto, TemplateGrantsDto } from "@/modules/core/designs/designs.module";
import { TemplateGrants } from "@/modules/core/sites/sites.module";

const notFound = "`design_request_not_found`";
const moved = "`design_request_moved`: its status does not allow this now.";

/**
 * Staff work custom design requests (docs/features/sites/custom-designs.md): review, accept at a
 * price, decline, release the design with its grant; set the default price; grant or take back a
 * private template by hand. Every change is audited.
 */
@ApiTags("admin-designs")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: staff admins only." })
@StaffOnly("admin")
@Controller()
export class StaffDesignRequestsController {
  constructor(
    private readonly reviews: DesignReviews,
    private readonly grants: TemplateGrants,
  ) {}

  @Get("design-requests")
  @ApiOperation({ operationId: "staffDesignRequests_list", summary: "Design requests", description: "Those in one status, or all that have not ended, oldest in their status first (up to 100); with every status's count and how many are stuck." })
  @ApiDataResponse(StaffDesignRequestsDto)
  list(@Query() query: ListStaffDesignRequestsDto): Promise<StaffDesignRequestsDto> {
    return this.reviews.list(query.status);
  }

  @Get("design-requests/:requestId")
  @ApiOperation({ operationId: "staffDesignRequests_get", summary: "One design request", description: "With its references, the account's owner and free designs left, and staff's price reason." })
  @ApiDataResponse(StaffDesignRequestDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  get(@Param("requestId", ParseUUIDPipe) requestId: string): Promise<StaffDesignRequestDto> {
    return this.reviews.get(requestId);
  }

  @Post("design-requests/:requestId/review")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "staffDesignRequests_review", summary: "Take a request into review", description: "The merchant sees someone has it. Audited." })
  @ApiDataResponse(StaffDesignRequestDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: moved })
  review(@CurrentStaff() staff: AuthenticatedStaff, @Param("requestId", ParseUUIDPipe) requestId: string): Promise<StaffDesignRequestDto> {
    return this.reviews.review(requestId, staff.id);
  }

  @Post("design-requests/:requestId/accept")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "staffDesignRequests_accept", summary: "Accept a request", description: "With a free design left it goes to work and nothing is charged; otherwise it waits 7 days for payment at the default price or the one given (another price needs a reason). The owner is emailed. Audited." })
  @ApiDataResponse(StaffDesignRequestDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`price`: `required` with no default; `reason`: `required` with another price)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: moved })
  accept(@CurrentStaff() staff: AuthenticatedStaff, @Param("requestId", ParseUUIDPipe) requestId: string, @Body() body: AcceptDesignDto): Promise<StaffDesignRequestDto> {
    return this.reviews.accept(requestId, staff.id, body);
  }

  @Post("design-requests/:requestId/decline")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "staffDesignRequests_decline", summary: "Decline a request", description: "Before it is accepted. The reason is shown to the merchant as written, and emailed. Audited." })
  @ApiDataResponse(StaffDesignRequestDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`reason`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: moved })
  decline(@CurrentStaff() staff: AuthenticatedStaff, @Param("requestId", ParseUUIDPipe) requestId: string, @Body() body: StaffReasonDto): Promise<StaffDesignRequestDto> {
    return this.reviews.decline(requestId, staff.id, body.reason);
  }

  @Post("design-requests/:requestId/release")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "staffDesignRequests_release", summary: "Release the design", description: "Grants the private template made for it to the account, and the request is ready (first, or after the changes). The owner is emailed. Audited." })
  @ApiDataResponse(StaffDesignRequestDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`templateKey`: `not_private`: no private template by that key in this release)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: moved })
  release(@CurrentStaff() staff: AuthenticatedStaff, @Param("requestId", ParseUUIDPipe) requestId: string, @Body() body: ReleaseDesignDto): Promise<StaffDesignRequestDto> {
    return this.reviews.release(requestId, staff.id, body.templateKey);
  }

  @Get("design-requests/:requestId/pictures/:fileId")
  @ApiOperation({ operationId: "staffDesignRequests_picture", summary: "A reference picture of a request", description: "Its thumbnail with `variant=thumbnail`." })
  @ApiOkResponse({ description: "The picture.", content: { "image/*": { schema: { type: "string", format: "binary" } } } })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async picture(@Param("requestId", ParseUUIDPipe) requestId: string, @Param("fileId", ParseUUIDPipe) fileId: string, @Query() query: DesignPictureQueryDto, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const file = await this.reviews.picture(requestId, fileId, query.variant === "thumbnail");
    res.setHeader("Cache-Control", "private, max-age=3600, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    return new StreamableFile(file.stream, { type: file.mimeType, length: file.sizeBytes, disposition: "inline" });
  }

  @Get("designs/settings")
  @ApiOperation({ operationId: "staffDesigns_settings", summary: "Custom designs' settings", description: "The default price, and the private templates in this release." })
  @ApiDataResponse(DesignSettingsDto)
  settings(): Promise<DesignSettingsDto> {
    return this.reviews.settings();
  }

  @Put("designs/settings/price")
  @ApiOperation({ operationId: "staffDesigns_setPrice", summary: "Set the default price", description: "In piastres; null for none. Send the revision read. Audited." })
  @ApiDataResponse(DesignSettingsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`price`)" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: changed since it was read." })
  setPrice(@CurrentStaff() staff: AuthenticatedStaff, @Body() body: SetDesignPriceDto): Promise<DesignSettingsDto> {
    return this.reviews.setPrice(staff.id, body);
  }

  @Get("customer-accounts/:accountId/template-grants")
  @ApiOperation({ operationId: "staffTemplateGrants_list", summary: "An account's private templates", description: "Each grant with how many of its stores use it, and every private template that can be granted." })
  @ApiDataResponse(TemplateGrantsDto)
  grantsOf(@Param("accountId", ParseUUIDPipe) accountId: string): Promise<TemplateGrantsDto> {
    return this.reviews.grantsOf(accountId);
  }

  @Put("customer-accounts/:accountId/template-grants/:templateKey")
  @ApiOperation({ operationId: "staffTemplateGrants_give", summary: "Grant a private template", description: "The account's stores may choose it. Giving one already given changes nothing. Audited." })
  @ApiDataResponse(TemplateGrantsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`template`: `not_private`)" })
  async give(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string, @Param("templateKey") templateKey: string): Promise<TemplateGrantsDto> {
    await this.grants.give({ templateKey, accountId, requestId: null, staffId: staff.id });
    return this.reviews.grantsOf(accountId);
  }

  @Delete("customer-accounts/:accountId/template-grants/:templateKey")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "staffTemplateGrants_revoke", summary: "Take a grant back", description: "The account can no longer choose it; a store that uses it keeps it until it chooses another. Audited with the reason." })
  @ApiDataResponse(TemplateGrantsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`reason`)" })
  async revoke(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string, @Param("templateKey") templateKey: string, @Body() body: StaffReasonDto): Promise<TemplateGrantsDto> {
    await this.grants.revoke({ templateKey, accountId, staffId: staff.id, reason: body.reason.trim() });
    return this.reviews.grantsOf(accountId);
  }
}
