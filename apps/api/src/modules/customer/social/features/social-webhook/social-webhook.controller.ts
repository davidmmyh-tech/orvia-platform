import { Controller, HttpCode, HttpStatus, Inject, Post, type RawBodyRequest, Req } from "@nestjs/common";
import { ApiBadRequestResponse, ApiHeader, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { SkipCsrf } from "@/common/security/csrf";
import { Public } from "@/common/security/public";
import { ProviderRejected } from "@/infra/providers/provider-error";
import { SOCIAL_PROVIDER, type SocialSlot, type SocialWebhookEvent } from "@/infra/providers/social/social.port";
import { PostPublisher, SocialAnalytics, SocialEvent } from "@/modules/core/social/social.module";

/**
 * The social provider tells us what became of a post, when an account lost its sign-in
 * (docs/features/social-publishing.md), and when it read an account's numbers again
 * (docs/features/social-analytics.md). Called by the provider's servers, so no session and no
 * CSRF: the adapter checks the signature instead, over the exact bytes received. Heard while the
 * flag is off too: a post sent before it was turned off still gets its answer.
 */
@ApiTags("webhooks")
@Public()
@SkipCsrf()
// The provider sends bursts from few addresses: a wider limit than the default 120 a minute.
@Throttle({ default: { limit: 600, ttl: 60_000 } })
@Controller("webhooks/social")
export class SocialWebhookController {
  constructor(
    @Inject(SOCIAL_PROVIDER) private readonly social: SocialSlot,
    private readonly publisher: PostPublisher,
    private readonly analytics: SocialAnalytics,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SocialWebhookController.name);
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "webhooks_social",
    summary: "Social provider events",
    description:
      "Public, for the social provider only: signed with the webhook secret (`webhook-id`, `webhook-timestamp`, `webhook-signature`), at most 5 minutes old. A post that was published or refused gets its answer; an account that lost its sign-in is marked to be connected again; an account whose numbers were read again is read by the next analytics sweep. Repeated events change nothing.",
  })
  @ApiHeader({ name: "webhook-id", required: true })
  @ApiHeader({ name: "webhook-timestamp", required: true })
  @ApiHeader({ name: "webhook-signature", required: true })
  @ApiNoContentResponse({ description: "Received (also for events Orvistra ignores)." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`bad_request`: no body." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: signature missing, wrong or too old." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no social provider is configured." })
  async receive(@Req() req: RawBodyRequest<Request>): Promise<void> {
    if (!this.social) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No social provider configured");
    if (!req.rawBody) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Webhook body missing");

    let event: SocialWebhookEvent;
    try {
      event = this.social.readWebhook({ rawBody: req.rawBody, headers: req.headers as Record<string, string | undefined> });
    } catch (error) {
      if (!(error instanceof ProviderRejected)) throw error;
      this.logger.warn({ event: SocialEvent.webhookRefused, provider: this.social.name, errorCode: error.errorCode }, "Social webhook refused");
      throw new AppException(ErrorCode.unauthorized, HttpStatus.UNAUTHORIZED, "Webhook signature invalid");
    }

    this.logger.info({ event: SocialEvent.webhookReceived, provider: this.social.name, kind: event.kind, eventId: event.eventId }, "Social webhook received");
    if (event.kind === "numbers_changed") await this.analytics.changed(event.accountRef);
    else await this.publisher.heard(event);
  }
}
