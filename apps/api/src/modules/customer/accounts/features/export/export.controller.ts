import { Controller, Get, Header, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Res, StreamableFile } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { AccountAccess, CurrentMember, DuringDeletion, type Membership } from "@/modules/core/accounts/accounts.module";
import { AccountExportDto, AccountExports, LatestExportDto } from "@/modules/core/exports/exports.module";

/**
 * The account's export (deleting-accounts-and-users.md, Export): asked for here, built by the
 * worker, downloaded here once ready. The owner only, also while a deletion is scheduled.
 */
@ApiTags("accounts")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not the account's owner." })
@Controller("accounts/:accountId/exports")
export class ExportController {
  constructor(private readonly exports: AccountExports) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @AccountAccess("owner")
  @DuringDeletion()
  @ApiOperation({
    operationId: "accounts_requestExport",
    summary: "Ask for the account's data",
    description:
      "Starts building a ZIP: `data.json` and a `files/` folder by workspace. The owner is emailed when it is ready; it can be downloaded for 7 days. While one is being prepared, asking again answers that one. A new export replaces the last.",
  })
  @ApiDataResponse(AccountExportDto)
  request(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<AccountExportDto> {
    return this.exports.request(caller.accountId, user.id);
  }

  @Get("latest")
  @AccountAccess("owner")
  @DuringDeletion()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ operationId: "accounts_latestExport", summary: "The account's newest export", description: "Its status, to show progress and the download. `export` is null when there is none, or the last one has expired." })
  @ApiDataResponse(LatestExportDto)
  async latest(@CurrentMember() caller: Membership): Promise<LatestExportDto> {
    return { export: await this.exports.latest(caller.accountId) };
  }

  @Get(":exportId/file")
  @AccountAccess("owner")
  @DuringDeletion()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ operationId: "accounts_downloadExport", summary: "Download an export", description: "The ZIP of a ready export, sent through the API after the access check; there is no public link." })
  @ApiOkResponse({ description: "The ZIP file.", content: { "application/zip": { schema: { type: "string", format: "binary" } } } })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such export of this account, or it is not ready, or it has expired." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMember() caller: Membership,
    @Param("exportId", ParseUUIDPipe) exportId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.exports.open(caller.accountId, exportId, user.id);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return new StreamableFile(file.stream, {
      type: "application/zip",
      length: file.sizeBytes,
      disposition: `attachment; filename="orvistra-export-${file.createdAt.toISOString().slice(0, 10)}.zip"`,
    });
  }
}
