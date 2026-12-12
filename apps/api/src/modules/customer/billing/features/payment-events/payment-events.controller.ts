import { Controller, HttpCode, HttpStatus, Param, Post, type RawBodyRequest, Req } from "@nestjs/common";
import { ApiBadRequestResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { SkipCsrf } from "../../../../../common/security/csrf";
import { Public } from "../../../../../common/security/public";
import { PaymentEvents } from "../../domain/payment-events";

/**
 * Payment providers tell us about payments (subscriptions-and-payments.md, The port and its
 * slots). Called by the provider's servers: no session and no CSRF, but each provider has its own
 * endpoint and signature check over the exact bytes, and each event id is handled once.
 */
@ApiTags("webhooks")
@Public()
@SkipCsrf()
@Throttle({ default: { limit: 600, ttl: 60_000 } })
@Controller("payments/events")
export class PaymentEventsController {
  constructor(private readonly events: PaymentEvents) {}

  @Post(":provider")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "payments_receiveEvent",
    summary: "Payment provider events",
    description: "Public, for the named provider only, signed its own way. A confirmed or failed payment settles it once; a lost chargeback is recorded as a refund and ends the subscription. A repeated event changes nothing.",
  })
  @ApiParam({ name: "provider", description: "The provider's name, as stored on its payments.", example: "simulated" })
  @ApiNoContentResponse({ description: "Received (also repeats, and events Orvia ignores)." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`bad_request`: no body." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: signature missing, wrong or too old." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no slot runs this provider." })
  async receive(@Param("provider") provider: string, @Req() req: RawBodyRequest<Request>): Promise<void> {
    if (!req.rawBody) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Event body missing");
    const result = await this.events.receive(provider, { rawBody: req.rawBody, headers: req.headers as Record<string, string | undefined> });
    if (result === "unknown_provider") throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such payment provider");
    if (result === "refused") throw new AppException(ErrorCode.unauthorized, HttpStatus.UNAUTHORIZED, "Event signature invalid");
  }
}
