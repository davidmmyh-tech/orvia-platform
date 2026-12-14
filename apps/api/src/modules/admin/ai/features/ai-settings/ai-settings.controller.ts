import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { AiSettings } from "../../domain/ai-settings";
import { AiBalanceCheckDto, AiModelOptionsDto, AiRatesRefreshDto, AiSettingsStateDto, SetAiSettingsDto } from "../../domain/ai-settings.dto";

/** What AI costs, and the credit's value (ai-and-chat.md). */
@ApiTags("ai", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
@StaffOnly("admin")
@Controller("ai-settings")
export class AiSettingsController {
  constructor(private readonly settings: AiSettings) {}

  @Get()
  @ApiOperation({ operationId: "aiSettings_get", summary: "AI settings", description: "Staff admins. The model and the credit's value (null until first saved: AI actions are refused), the provider and model in use with its published prices, today's cost and the provider balance, and the last 30 days by provider and by model." })
  @ApiDataResponse(AiSettingsStateDto)
  get(): Promise<AiSettingsStateDto> {
    return this.settings.state();
  }

  @Put()
  @ApiOperation({ operationId: "aiSettings_update", summary: "Change the AI settings", description: "Staff admins. Applies to actions from now. A model newly chosen has its prices read from the provider first. Recorded as `ai_settings.updated` with the fields changed." })
  @ApiDataResponse(AiSettingsStateDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`; on `textModel`, rule `unknown_model`: not a live text model priced by the token." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`: the provider's prices for the new model could not be read; nothing was saved." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: saved by someone else since it was read." })
  update(@CurrentStaff() staff: AuthenticatedStaff, @Body() body: SetAiSettingsDto): Promise<AiSettingsStateDto> {
    return this.settings.save(body, staff.id);
  }

  @Get("models")
  @ApiOperation({ operationId: "aiSettings_models", summary: "The models to choose from", description: "Staff admins. The models the provider offers now for each use case, read from the provider at each call: today, the live text models. Whether one can be used (priced by the token) is checked when it is saved." })
  @ApiDataResponse(AiModelOptionsDto)
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`: the provider's models could not be read." })
  models(): Promise<AiModelOptionsDto> {
    return this.settings.models();
  }

  @Post("rates-refresh")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "aiSettings_refreshRates",
    summary: "Read the model's prices now",
    description:
      "Staff admins. The worker reads the published prices of the model in use once a day; this reads them at once. Answers 200 also when the provider could not be read: `status` says so, and the prices last read stay. A changed price raises a staff alert.",
  })
  @ApiDataResponse(AiRatesRefreshDto)
  refreshRates(@CurrentStaff() staff: AuthenticatedStaff): Promise<AiRatesRefreshDto> {
    return this.settings.refreshRates(staff.id);
  }

  @Post("balance-check")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "aiSettings_checkBalance",
    summary: "Read the AI provider's balance now",
    description:
      "Staff admins. The worker reads the balance every hour; this reads it at once, for after funds were added (an empty balance refuses AI actions until it is read again). Answers 200 also when the provider could not be read: `status` says so. A low, empty or unreadable balance raises a staff alert, each at most once a day.",
  })
  @ApiDataResponse(AiBalanceCheckDto)
  checkBalance(@CurrentStaff() staff: AuthenticatedStaff): Promise<AiBalanceCheckDto> {
    return this.settings.checkBalance(staff.id);
  }
}
