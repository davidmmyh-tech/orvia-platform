/**
 * Creating the first admin on a new server (first-time-setup.md). No sign-in: the setup token is the
 * proof, and the routes close once an admin exists.
 */
import { Body, Controller, Get, HttpStatus, Post, Res } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Public } from "@/common/security/public";
import { AppConfig } from "@/config/app-config";
import { setSessionCookie } from "../../domain/session-cookie";
import { StaffProfileDto } from "../../domain/staff-profile.dto";
import { FirstSetupDto, SetupStatusDto } from "./first-setup.dto";
import { FirstSetupService } from "./first-setup.service";

@ApiTags("auth", "admin")
@Public()
@Controller("auth/setup")
export class FirstSetupController {
  constructor(
    private readonly service: FirstSetupService,
    private readonly config: AppConfig,
  ) {}

  @Get()
  @ApiOperation({
    operationId: "auth_setupStatus",
    summary: "First-time setup status",
    description: "Public. Whether the first admin can still be created here, and whether a setup token is needed.",
  })
  @ApiDataResponse(SetupStatusDto)
  status(): Promise<SetupStatusDto> {
    return this.service.status();
  }

  @Post()
  // 5 attempts per IP per 15 minutes, so the setup token cannot be guessed (docs/features/first-time-setup.md).
  @Throttle({ default: { limit: 5, ttl: 15 * 60 * 1000 } })
  @ApiOperation({
    operationId: "auth_setup",
    summary: "Create the first admin",
    description:
      "Public, only while no staff account exists. Outside local it needs the server's SETUP_TOKEN. Creates an admin and signs them in (sets the orvistra_staff_session cookie).",
  })
  @ApiDataResponse(StaffProfileDto, { status: HttpStatus.CREATED, description: "The first admin, signed in." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({
    type: ErrorResponse,
    description: "`setup_token_invalid`, `setup_closed` (no SETUP_TOKEN on this server) or `csrf_invalid`",
  })
  @ApiConflictResponse({ type: ErrorResponse, description: "`setup_done`: a staff account already exists." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async setup(@Body() body: FirstSetupDto, @Res({ passthrough: true }) res: Response): Promise<StaffProfileDto> {
    const { profile, token } = await this.service.setup(body);
    setSessionCookie(res, token, this.config);
    return profile;
  }
}
