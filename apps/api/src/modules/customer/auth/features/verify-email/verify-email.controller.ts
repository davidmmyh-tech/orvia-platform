/** Opening the verification link, which completes the sign-up (sign-up-and-sign-in.md). Public. */
import { Body, Controller, HttpCode, Post, Res } from "@nestjs/common";
import { ApiBadRequestResponse, ApiForbiddenResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Public } from "@/common/security/public";
import { AppConfig } from "@/config/app-config";
import { setCustomerSessionCookie, SignupGate } from "@/modules/core/auth/auth.module";
import { TokenDto, VerifiedDto } from "./verify-email.dto";
import { VerifyEmailService } from "./verify-email.service";

@ApiTags("auth")
@Public()
@Controller("auth")
export class VerifyEmailController {
  constructor(
    private readonly service: VerifyEmailService,
    private readonly gate: SignupGate,
    private readonly config: AppConfig,
  ) {}

  @Post("email-verification")
  @HttpCode(200)
  @ApiOperation({
    operationId: "auth_verifyEmail",
    summary: "Open the verification link",
    description:
      "Public, with the link's token. Creates the user, account, first workspace and admin membership, removes the other pending sign-ups for that email, and signs in (sets orvistra_customer_session).",
  })
  @ApiDataResponse(VerifiedDto, { description: "Signed in." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`token_invalid` (used, expired or unknown) or `validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`signup_closed` or `csrf_invalid`" })
  async verify(@Body() body: TokenDto, @Res({ passthrough: true }) res: Response): Promise<VerifiedDto> {
    await this.gate.assertOpen();
    const { sessionToken, workspaceId, accountId, plan } = await this.service.verify(body.token);
    setCustomerSessionCookie(res, sessionToken, this.config);
    return { workspaceId, accountId, plan };
  }
}
