import { Body, Controller, HttpStatus, Param, Put } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { FeatureFlags } from "../../domain/feature-flags";
import { FlagDto, SetFlagDto, toFlag } from "../../domain/flag.dto";
import { FLAG_KEYS, isFlagKey } from "../../domain/flag-registry";

@ApiTags("flags", "admin")
@ApiCookieAuth("orvia_staff_session")
@StaffOnly("admin")
@Controller("flags")
export class SetFlagController {
  constructor(private readonly flags: FeatureFlags) {}

  @Put(":flagKey")
  @ApiOperation({
    operationId: "flags_set",
    summary: "Turn a feature flag on or off",
    description: "Admin role only. Every API process and the worker see it within 5 seconds. A change writes the audit event `flag.changed`; setting the current value changes nothing.",
  })
  @ApiParam({ name: "flagKey", enum: FLAG_KEYS, enumName: "FlagKey" })
  @ApiDataResponse(FlagDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (not an admin) or `csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such flag." })
  async set(@Param("flagKey") flagKey: string, @Body() body: SetFlagDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<FlagDto> {
    if (!isFlagKey(flagKey)) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Unknown flag");
    return toFlag(await this.flags.set(flagKey, body.enabled, actor.id));
  }
}
