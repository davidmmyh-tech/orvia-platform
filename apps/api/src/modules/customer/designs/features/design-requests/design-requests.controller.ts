/** A store's custom design requests, for the account's owner and admins (docs/features/sites/custom-designs.md). */
import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiBody, ApiConflictResponse, ApiConsumes, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiPayloadTooLargeResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse, ApiUnsupportedMediaTypeResponse } from "@nestjs/swagger";
import type { Response } from "express";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { CreateDesignRequestDto, DesignPaymentDto, DesignPayments, DesignPictureQueryDto, DesignReferencePictureDto, DesignRequestDto, DesignRequests, DesignsDto, PayDesignDto, RequestDesignChangesDto } from "@/modules/core/designs/designs.module";
import { type UploadedBytes, UploadInterceptor } from "@/modules/core/files/files.module";

const refusals = "`forbidden` (a member: only the account's owner and admins), `account_pending_deletion`, `account_suspended`";
const notFound = "`design_request_not_found`";
const noFile = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "file", rule: "required" }]);

@ApiTags("designs")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/design-requests")
export class DesignRequestsController {
  constructor(
    private readonly requests: DesignRequests,
    private readonly payments: DesignPayments,
  ) {}

  @Get()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "designRequests_list", summary: "The store's design requests", description: "Newest first, with the account's free designs left and whether new requests are taken. A ready design the store switched to shows as delivered." })
  @ApiDataResponse(DesignsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  list(@CurrentMember() caller: Membership): Promise<DesignsDto> {
    return this.requests.list(caller.workspaceId!, caller.accountId);
  }

  @Post()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "designRequests_create", summary: "Ask for a design", description: "The store's pages that matter most, notes and 1 to 10 references (a link, a picture uploaded first, or both, each with what they like about it). One per store until it ends." })
  @ApiDataResponse(DesignRequestDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`references`, `references[n].url`: `invalid`, `references[n]`: `link_or_picture`, `references[n].pictureId`: `not_found`, `references`: `picture_twice`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`designs_closed\` (flag \`custom_designs\` off), ${refusals}` })
  @ApiConflictResponse({ type: ErrorResponse, description: "`design_request_open`: the store has one that has not ended." })
  create(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: CreateDesignRequestDto): Promise<DesignRequestDto> {
    return this.requests.create(caller.workspaceId!, caller.accountId, user.id, body);
  }

  @Post("pictures")
  @WorkspaceAccess("admin")
  @UseInterceptors(UploadInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiBody({ schema: { type: "object", properties: { file: { type: "string", format: "binary", description: "One picture, at most 10 MB: JPEG, PNG or WebP." } } } })
  @ApiOperation({ operationId: "designRequests_uploadPicture", summary: "Upload a reference picture", description: "Kept apart from the workspace's files: never listed nor counted in storage. Name it in a request or its changes within a day, or it is deleted." })
  @ApiDataResponse(DesignReferencePictureDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`file`: `required`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: "`file_too_large`" })
  @ApiUnsupportedMediaTypeResponse({ type: ErrorResponse, description: "`file_type_unsupported`" })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  upload(@CurrentMember() caller: Membership, @UploadedFile() file: UploadedBytes | undefined): Promise<DesignReferencePictureDto> {
    if (!file?.buffer.length) throw noFile();
    return this.requests.uploadPicture(caller.workspaceId!, file.buffer);
  }

  @Get(":requestId")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "designRequests_get", summary: "One of the store's design requests" })
  @ApiDataResponse(DesignRequestDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  get(@CurrentMember() caller: Membership, @Param("requestId", ParseUUIDPipe) requestId: string): Promise<DesignRequestDto> {
    return this.requests.get(caller.workspaceId!, requestId);
  }

  @Post(":requestId/pay")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "designRequests_pay", summary: "Pay for an accepted design", description: "At the price staff set, through the payment provider: a real one answers `pending` with its page to pay on, the simulator confirms at once. A payment already waiting is given again; the same key again answers the same payment." })
  @ApiDataResponse(DesignPaymentDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: "`design_request_moved`: it does not wait for payment." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`payments_unavailable`" })
  pay(@CurrentMember() caller: Membership, @Param("requestId", ParseUUIDPipe) requestId: string, @Body() body: PayDesignDto): Promise<DesignPaymentDto> {
    return this.payments.pay(caller.workspaceId!, requestId, body.purchaseKey);
  }

  @Post(":requestId/cancel")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "designRequests_cancel", summary: "Cancel a design request", description: "Before work starts, and not while a payment of it waits on the provider's page. A free design it used is given back." })
  @ApiDataResponse(DesignRequestDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: "`design_request_moved`" })
  cancel(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("requestId", ParseUUIDPipe) requestId: string): Promise<DesignRequestDto> {
    return this.requests.cancel(caller.workspaceId!, requestId, user.id);
  }

  @Post(":requestId/changes")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "designRequests_requestChanges", summary: "Ask for the one round of changes", description: "Once, while the design is ready the first time (one round, and no more). References are optional." })
  @ApiDataResponse(DesignRequestDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`changes`, `references…` as when sending)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: "`design_changes_used`, or `design_request_moved`: it is not ready." })
  requestChanges(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("requestId", ParseUUIDPipe) requestId: string, @Body() body: RequestDesignChangesDto): Promise<DesignRequestDto> {
    return this.requests.requestChanges(caller.workspaceId!, requestId, user.id, body);
  }

  @Get(":requestId/pictures/:fileId")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "designRequests_picture", summary: "A reference picture of the request", description: "Its thumbnail with `variant=thumbnail`." })
  @ApiOkResponse({ description: "The picture.", content: { "image/*": { schema: { type: "string", format: "binary" } } } })
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such picture in this request, or deleted." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  async picture(@CurrentMember() caller: Membership, @Param("requestId", ParseUUIDPipe) requestId: string, @Param("fileId", ParseUUIDPipe) fileId: string, @Query() query: DesignPictureQueryDto, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const file = await this.requests.picture(caller.workspaceId!, requestId, fileId, query.variant === "thumbnail");
    res.setHeader("Cache-Control", "private, max-age=3600, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    return new StreamableFile(file.stream, { type: file.mimeType, length: file.sizeBytes, disposition: "inline" });
  }
}
