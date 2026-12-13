import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { SetTrialSettingDto, TrialSettingStateDto } from "../../domain/trial-setting.dto";
import { TrialSettings } from "../../domain/trial-settings";

/** The product's trial (billing/trial-and-limits.md): on or off, days, limits and its landing card. */
@ApiTags("billing", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
@StaffOnly("admin")
@Controller("trial-settings")
export class TrialSettingsController {
  constructor(private readonly settings: TrialSettings) {}

  @Get()
  @ApiOperation({ operationId: "trialSettings_get", summary: "The trial setting", description: "Staff admins. The setting (null until first saved: no trial), whether the landing shows its card, and the numbers to watch." })
  @ApiDataResponse(TrialSettingStateDto)
  get(): Promise<TrialSettingStateDto> {
    return this.settings.state();
  }

  @Put()
  @ApiOperation({
    operationId: "trialSettings_update",
    summary: "Change the trial setting",
    description:
      "Staff admins. New trials start under it, and running trials follow it: its limits, and their end moved by the change in days (an end already passed ends the trial now); this month's AI credits move by the change in allowance. Saved on: older accounts that never had a decision get their trial now. A change to what the landing shows refreshes it. Recorded as `trial_settings.updated` with the fields changed.",
  })
  @ApiDataResponse(TrialSettingStateDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`days`, `limits.users.max`, `card.name.ar`: `required`, `tooLong`, `unknownField` or `invalid`)" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: saved by someone else since `revision`." })
  update(@Body() body: SetTrialSettingDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<TrialSettingStateDto> {
    return this.settings.save(body, actor.id);
  }
}
