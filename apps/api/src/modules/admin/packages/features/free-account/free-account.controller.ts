import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { FreeAccountSettings, FreeAccountStateDto, SetFreeAccountSettingDto } from "@/modules/core/packages/packages.module";

/** The free account (billing/free-account.md): the AI credits a new account gets once, and the numbers to watch. */
@ApiTags("billing", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
@StaffOnly("admin")
@Controller("free-account")
export class FreeAccountController {
  constructor(private readonly settings: FreeAccountSettings) {}

  @Get()
  @ApiOperation({ operationId: "freeAccount_get", summary: "The free account's setting", description: "Staff admins. The setting (null until first saved: no free credits), the base storage every account has, and the numbers to watch." })
  @ApiDataResponse(FreeAccountStateDto)
  get(): Promise<FreeAccountStateDto> {
    return this.settings.state();
  }

  @Put()
  @ApiOperation({
    operationId: "freeAccount_update",
    summary: "Change the free account's setting",
    description: "Staff admins. Accounts activated from now get these AI credits, once, never renewed and never expiring; accounts already activated keep what they got. The landing's pricing refreshes. Recorded as `free_account_settings.updated`.",
  })
  @ApiDataResponse(FreeAccountStateDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`aiCredits`)" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: saved by someone else since `revision`." })
  update(@Body() body: SetFreeAccountSettingDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<FreeAccountStateDto> {
    return this.settings.save(body, actor.id);
  }
}
