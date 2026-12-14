import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { AiSettings } from "../../domain/ai-settings";
import { AiBalanceCheckDto, AiSettingsStateDto, SetAiSettingsDto } from "../../domain/ai-settings.dto";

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
  @ApiOperation({ operationId: "aiSettings_get", summary: "AI settings", description: "Staff admins. Token prices and the credit's value (null until first saved: AI actions are refused), the provider and model in use, and chat replies in the last 30 days by provider." })
  @ApiDataResponse(AiSettingsStateDto)
  get(): Promise<AiSettingsStateDto> {
    return this.settings.state();
  }

  @Put()
  @ApiOperation({ operationId: "aiSettings_update", summary: "Change the AI settings", description: "Staff admins. Applies to actions from now. Recorded as `ai_settings.updated` with the fields changed." })
  @ApiDataResponse(AiSettingsStateDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: saved by someone else since it was read." })
  update(@CurrentStaff() staff: AuthenticatedStaff, @Body() body: SetAiSettingsDto): Promise<AiSettingsStateDto> {
    return this.settings.save(body, staff.id);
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
