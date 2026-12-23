/** A shopper writes to the store they are looking at (docs/features/sites/messages.md). */
import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiForbiddenResponse, ApiHeader, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiSecurity, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { INTERNAL_KEY_SCHEME, STORE_ID_HEADER } from "@/common/security/internal-key";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CreateStoreMessageDto, MESSAGES_PER_HOUR, StoreMessageFormDto, StoreMessages } from "@/modules/core/inbox/inbox.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";
import { CurrentStore } from "@/modules/storefront/access/access.module";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@Controller("storefront/messages")
export class StorefrontMessagesController {
  constructor(private readonly messages: StoreMessages) {}

  @Get("form")
  @ApiOperation({ operationId: "storefront_messageForm", summary: "Whether the request's store takes messages", description: "The sites app only, for its contact page: the form is drawn only while this is open. Kept with the store's pages." })
  @ApiDataResponse(StoreMessageFormDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
  async form(@CurrentStore() scope: StoreScope): Promise<StoreMessageFormDto> {
    return { open: await this.messages.formOpen(scope) };
  }

  @Post()
  @HttpCode(204)
  @Throttle({ default: { limit: MESSAGES_PER_HOUR, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "storefront_sendMessage",
    summary: "Send the request's store a message",
    description: "The sites app only, for a shopper on a public store. A complaint, feedback or a question, with an email or a phone (at least one). Limited per shopper and store (5 an hour).",
  })
  @ApiNoContentResponse({ description: "Taken." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`kind`, `body`, `name`, `email` (`required`: neither an email nor a phone), `phone` (`invalid`), `language`)" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`store_messages_closed`: the `store_messages` flag is off." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`: no store has this id." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_open`: the store is not public (a draft, suspended, unavailable)." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async send(@CurrentStore() scope: StoreScope, @Body() body: CreateStoreMessageDto): Promise<void> {
    await this.messages.create(scope, body);
  }
}
