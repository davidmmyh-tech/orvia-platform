/** Signing up, and sending the verification link again (sign-up-and-sign-in.md). Public, and rate limited. */
import { Body, Controller, Headers, HttpCode, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { Public } from "@/common/security/public";
import { COUNTRY_HEADER } from "@/modules/core/auth/auth.module";
import { EmailOnlyDto, RegisterDto } from "./register.dto";
import { RegisterService } from "./register.service";

const HOUR = 60 * 60 * 1000;

@ApiTags("auth")
@Public()
@Controller("auth")
export class RegisterController {
  constructor(private readonly service: RegisterService) {}

  @Post("register")
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: HOUR } })
  @ApiOperation({
    operationId: "auth_register",
    summary: "Sign up",
    description:
      "Public, from Egypt only (Cloudflare's CF-IPCountry; checked, never stored). Stores a pending sign-up and emails a link to confirm the address; nothing else exists until the link is opened. Answers the same when the email already has a user (that user gets a notice instead).",
  })
  @ApiNoContentResponse({ description: "Check your email." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`signup_closed` (flag `customer_signup` off), `signup_country_not_allowed` (not from Egypt) or `csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`: 5 sign-ups an hour per IP." })
  register(@Body() body: RegisterDto, @Headers(COUNTRY_HEADER) country: string | undefined): Promise<void> {
    return this.service.register(body, country);
  }

  @Post("email-verification/resend")
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @ApiOperation({
    operationId: "auth_resendVerification",
    summary: "Send the verification link again",
    description: "Public. Answers the same whether or not the email has a pending sign-up. At most 3 links an hour per email.",
  })
  @ApiNoContentResponse({ description: "If a sign-up is waiting, a new link is on its way." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`: 10 an hour per IP." })
  resend(@Body() body: EmailOnlyDto): Promise<void> {
    return this.service.resend(body);
  }
}
