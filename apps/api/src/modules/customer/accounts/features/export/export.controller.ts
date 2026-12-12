import { Controller, Get, Header, Res, StreamableFile } from "@nestjs/common";
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { Response } from "express";
import { PinoLogger } from "nestjs-pino";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { Clock } from "../../../../../infra/clock/clock";
import { type AuthenticatedUser, CurrentUser } from "../../../auth/auth.module";
import { AccountAccess, CurrentMember, DuringDeletion } from "../../domain/account-access.guard";
import { AccountsEvent } from "../../domain/accounts.events";
import type { Membership } from "../../domain/membership";
import { AccountExport } from "./account-export";

@ApiTags("accounts")
@ApiCookieAuth("orvia_customer_session")
@Controller("accounts/:accountId/export")
export class ExportController {
  constructor(
    private readonly exporter: AccountExport,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ExportController.name);
  }

  @Get()
  @AccountAccess("owner")
  @DuringDeletion()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ operationId: "accounts_export", summary: "Download the account's data", description: "A ZIP: `data.json` and a `files/` folder by workspace. The owner only, also while a deletion is scheduled." })
  @ApiOkResponse({ description: "The ZIP file.", content: { "application/zip": { schema: { type: "string", format: "binary" } } } })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  async export(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const now = this.clock.now();
    const zip = await this.exporter.build(caller.accountId, now);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="orvia-export-${now.toISOString().slice(0, 10)}.zip"`);
    this.logger.info({ event: AccountsEvent.exported, accountId: caller.accountId, userId: user.id, bytes: zip.byteLength }, "Account exported");
    return new StreamableFile(zip);
  }
}
