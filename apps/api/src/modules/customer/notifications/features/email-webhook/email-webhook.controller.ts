import { Controller, HttpCode, HttpStatus, Inject, Post, type RawBodyRequest, Req } from "@nestjs/common";
import { ApiBadRequestResponse, ApiHeader, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { SkipCsrf } from "../../../../../common/security/csrf";
import { Public } from "../../../../../common/security/public";
import { EMAIL_PROVIDER, type EmailProvider, type EmailWebhookEvent } from "../../../../../infra/providers/email/email-provider.port";
import { ProviderRejected } from "../../../../../infra/providers/provider-error";
import { emailHash, EmailSuppressions, hashPrefix } from "../../domain/email-suppressions";
import { NotificationEvent } from "../../domain/notifications.events";

/**
 * The email provider tells us about bounces and complaints (admin-views-bounces-and-recovery.md).
 * Called by the provider's servers, so no session and no CSRF: the adapter checks the signature
 * instead, over the exact bytes received.
 */
@ApiTags("webhooks")
@Public()
@SkipCsrf()
// The provider sends bursts from few addresses: a wider limit than the default 120 a minute.
@Throttle({ default: { limit: 600, ttl: 60_000 } })
@Controller("webhooks/email")
export class EmailWebhookController {
  constructor(
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    private readonly suppressions: EmailSuppressions,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(EmailWebhookController.name);
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "webhooks_email",
    summary: "Email provider events",
    description:
      "Public, for the email provider only: signed with the webhook secret (`svix-id`, `svix-timestamp`, `svix-signature`), at most 5 minutes old. A permanent bounce or a complaint suppresses the address; an address taken off the provider's list is lifted. Repeated events change nothing.",
  })
  @ApiHeader({ name: "svix-id", required: true })
  @ApiHeader({ name: "svix-timestamp", required: true })
  @ApiHeader({ name: "svix-signature", required: true })
  @ApiNoContentResponse({ description: "Received (also for events Orvia ignores)." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`bad_request`: no body." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: signature missing, wrong or too old." })
  async receive(@Req() req: RawBodyRequest<Request>): Promise<void> {
    if (!req.rawBody) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Webhook body missing");

    let event: EmailWebhookEvent;
    try {
      event = this.email.readWebhook({ rawBody: req.rawBody, headers: req.headers as Record<string, string | undefined> });
    } catch (error) {
      if (!(error instanceof ProviderRejected)) throw error;
      this.logger.warn({ event: NotificationEvent.webhookRefused, provider: this.email.name, errorCode: error.errorCode }, "Email webhook refused");
      throw new AppException(ErrorCode.unauthorized, HttpStatus.UNAUTHORIZED, "Webhook signature invalid");
    }

    this.logger.info({ event: NotificationEvent.webhookReceived, provider: this.email.name, kind: event.kind, eventId: event.eventId }, "Email webhook received");
    if (event.kind === "bounced" || event.kind === "complained") {
      const added = await this.suppressions.suppress(event.recipients, event.kind, event.eventId);
      for (const hash of added) {
        this.logger.info({ event: NotificationEvent.addressSuppressed, reason: event.kind, emailHash: hashPrefix(hash), eventId: event.eventId }, "Email address suppressed");
      }
    } else if (event.kind === "unsuppressed") {
      for (const recipient of event.recipients) {
        if (await this.suppressions.lift(recipient)) {
          this.logger.info({ event: NotificationEvent.addressUnsuppressed, emailHash: hashPrefix(emailHash(recipient)), eventId: event.eventId }, "Email address unsuppressed by the provider");
        }
      }
    }
  }
}
