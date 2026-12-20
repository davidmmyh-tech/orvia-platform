import { Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, type RawBodyRequest, Req } from "@nestjs/common";
import { ApiBadRequestResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { SkipCsrf } from "@/common/security/csrf";
import { Public } from "@/common/security/public";
import { OnlinePayments } from "@/modules/core/commerce/commerce.module";

/**
 * A store's gateway tells us about its payments (docs/features/commerce/online-payment.md).
 * Called by the gateway's servers: no session and no CSRF, one address per store and gateway,
 * the signature checked with that store's own keys, and each message handled once.
 */
@ApiTags("webhooks")
@Public()
@SkipCsrf()
@Throttle({ default: { limit: 120, ttl: 60_000 } })
@Controller("store-payments")
export class GatewayMessagesController {
  constructor(private readonly payments: OnlinePayments) {}

  @Post(":storeId/:gateway/messages")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "storePayments_receiveMessage",
    summary: "A store's gateway's message",
    description:
      "Public, signed with the store's own keys. A payment paid in time sends its order to the merchant; failed, it ends the order; refunded in the gateway, the order says so. One that does not match the store, order, payment, amount and currency asked for marks nothing. A repeated message changes nothing.",
  })
  @ApiParam({ name: "storeId", format: "uuid" })
  @ApiParam({ name: "gateway", description: "The gateway's name, as the store connected it.", example: "simulated" })
  @ApiNoContentResponse({ description: "Received (also repeats, mismatches and messages the store does not act on)." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`bad_request`: no body, or a store id that is not a uuid." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: signature missing or wrong." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the store has no such gateway connected." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async receive(@Param("storeId", new ParseUUIDPipe()) storeId: string, @Param("gateway") gateway: string, @Req() req: RawBodyRequest<Request>): Promise<void> {
    if (!req.rawBody) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Message body missing");
    const outcome = await this.payments.receive(storeId, gateway, { rawBody: req.rawBody, headers: req.headers as Record<string, string | undefined> });
    if (outcome === "unknown_store") throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such gateway for this store");
    if (outcome === "refused") throw new AppException(ErrorCode.unauthorized, HttpStatus.UNAUTHORIZED, "Message signature invalid");
  }
}
