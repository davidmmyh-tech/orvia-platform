/** A shopper's live chat with the store they are looking at (docs/features/sites/messages.md). */
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiBody, ApiConflictResponse, ApiConsumes, ApiExtraModels, ApiForbiddenResponse, ApiHeader, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiPayloadTooLargeResponse, ApiSecurity, ApiServiceUnavailableResponse, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse, ApiUnsupportedMediaTypeResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CHAT_TOKEN_HEADER, INTERNAL_KEY_SCHEME, STORE_ID_HEADER } from "@/common/security/internal-key";
import { type UploadedBytes, UploadInterceptor } from "@/modules/core/files/files.module";
import { ChatBubbleDto, chatLineBody, ChatPictureQueryDto, ChatSettings, ChatSpanDto, CHATS_PER_HOUR, LeaveChatContactDto, LINES_PER_MINUTE, SendChatLineDto, ShopperChatDto, ShopperChatSentDto, ShopperChatStateDto, StoreChats } from "@/modules/core/inbox/inbox.module";
import { RealtimeTicketDto } from "@/modules/core/realtime/realtime.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";
import { ChatTokenOf, CurrentStore } from "@/modules/storefront/access/access.module";
import { ShopperChatTickets } from "./shopper-chat-tickets";

const closed = "`store_messages_closed`: the `store_messages` flag is off.";
const pictureRefusals = {
  tooLarge: "`file_too_large`: the picture is over 10 MB.",
  unsupported: "`file_type_unsupported`: not a JPEG, PNG or WebP that can be read.",
  down: "`storage_unavailable`: nothing was sent; try again.",
};

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiExtraModels(ChatSpanDto)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@ApiHeader({ name: CHAT_TOKEN_HEADER, required: false, description: "The token in the shopper's chat cookie on the store's host: their chat while it is open and spoken in within a day." })
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
@Controller("storefront/chat")
export class StorefrontChatController {
  constructor(
    private readonly chats: StoreChats,
    private readonly settings: ChatSettings,
    private readonly tickets: ShopperChatTickets,
  ) {}

  @Get("bubble")
  @ApiOperation({ operationId: "storefront_chatBubble", summary: "Whether the store's pages draw the chat bubble", description: "The sites app only, for every page of a store: the bubble and the hours it tells. Kept with the store's pages; a change to the settings clears it." })
  @ApiDataResponse(ChatBubbleDto)
  async bubble(@CurrentStore() scope: StoreScope): Promise<ChatBubbleDto> {
    const settings = await this.settings.forStore(scope);
    return { on: settings !== null, hours: settings?.hours ?? null, timeZone: this.settings.timeZone };
  }

  @Get()
  @ApiOperation({ operationId: "storefront_chat", summary: "The chat bubble's state and the shopper's chat", description: "Off, open or away now, the hours, and the chat this browser's token opens with its lines. Asked when the bubble opens, and again when the live connection says so (or every 3 seconds without one)." })
  @ApiDataResponse(ShopperChatStateDto)
  state(@CurrentStore() scope: StoreScope, @ChatTokenOf() token: string | undefined): Promise<ShopperChatStateDto> {
    return this.chats.state(scope, token);
  }

  @Post()
  @Throttle({ default: { limit: CHATS_PER_HOUR, ttl: 60 * 60 * 1000 } })
  @UseInterceptors(UploadInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiBody(chatLineBody({ language: { type: "string", enum: ["en", "ar"] } }))
  @ApiOperation({ operationId: "storefront_startChat", summary: "Start a chat with its first line", description: "Within the store's hours only. Words, a picture or both. Answers the chat's token once: the sites app keeps it in a cookie on the store's host for a day. Limited per shopper and store (3 an hour)." })
  @ApiDataResponse(ShopperChatSentDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`body`: too long, or `required` with no picture; `language`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_chat_away`: the chat is off, the store is not public, or it is outside its hours (leave a message instead)." })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: pictureRefusals.tooLarge })
  @ApiUnsupportedMediaTypeResponse({ type: ErrorResponse, description: pictureRefusals.unsupported })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: pictureRefusals.down })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  start(@CurrentStore() scope: StoreScope, @Body() body: SendChatLineDto, @UploadedFile() file: UploadedBytes | undefined): Promise<ShopperChatSentDto> {
    return this.chats.start(scope, { body: body.body, picture: file?.buffer }, body.language ?? "en");
  }

  @Post("lines")
  @Throttle({ default: { limit: LINES_PER_MINUTE, ttl: 60_000 } })
  @UseInterceptors(UploadInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiBody(chatLineBody())
  @ApiOperation({ operationId: "storefront_sayInChat", summary: "Send a line in the shopper's chat", description: "In the chat the token opens; taken outside hours too, since the merchant may still answer. Words, a picture or both. Limited per shopper and store (30 a minute)." })
  @ApiDataResponse(ShopperChatSentDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`body`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_chat_not_found`: no token, or its chat is closed or older than a day (start one again)." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_chat_away`: the chat was switched off, or the store is not public." })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: pictureRefusals.tooLarge })
  @ApiUnsupportedMediaTypeResponse({ type: ErrorResponse, description: pictureRefusals.unsupported })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: pictureRefusals.down })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  say(@CurrentStore() scope: StoreScope, @ChatTokenOf() token: string | undefined, @Body() body: SendChatLineDto, @UploadedFile() file: UploadedBytes | undefined): Promise<ShopperChatSentDto> {
    return this.chats.say(scope, token, { body: body.body, picture: file?.buffer });
  }

  @Put("contact")
  @Throttle({ default: { limit: 10, ttl: 60 * 60 * 1000 } })
  @ApiOperation({ operationId: "storefront_leaveChatContact", summary: "Leave how to be reached", description: "Asked by the bubble when nobody answered for 5 minutes: an email or a phone, at least one, and a name if wanted." })
  @ApiDataResponse(ShopperChatDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`email` with `required`: neither; `phone` with `invalid`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_chat_not_found`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  leaveContact(@CurrentStore() scope: StoreScope, @ChatTokenOf() token: string | undefined, @Body() body: LeaveChatContactDto): Promise<ShopperChatDto> {
    return this.chats.leaveContact(scope, token, body);
  }

  @Post("ticket")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ operationId: "storefront_chatTicket", summary: "A ticket for the chat's live connection", description: "Opens one socket at `/v1/realtime`, within 60 seconds, that hears `chat.changed` for this chat only (docs/features/realtime.md)." })
  @ApiDataResponse(RealtimeTicketDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_chat_not_found`" })
  async ticket(@CurrentStore() scope: StoreScope, @ChatTokenOf() token: string | undefined): Promise<RealtimeTicketDto> {
    return this.tickets.issue(scope, await this.chats.chatIdOf(scope, token));
  }

  @Get("pictures/:fileId")
  @ApiOperation({ operationId: "storefront_chatPicture", summary: "A picture of the shopper's chat", description: "Only a picture sent in the chat the token opens, by either side; its thumbnail with `variant=thumbnail`." })
  @ApiOkResponse({ description: "The picture.", content: { "image/*": { schema: { type: "string", format: "binary" } } } })
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_chat_not_found`, or `not_found`: no such picture in this chat." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  async picture(@CurrentStore() scope: StoreScope, @ChatTokenOf() token: string | undefined, @Param("fileId", ParseUUIDPipe) fileId: string, @Query() query: ChatPictureQueryDto, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const file = await this.chats.shopperPicture(scope, token, fileId, query.variant === "thumbnail");
    // Only for the browser holding the chat's cookie: kept by it, never by a shared cache.
    res.setHeader("Cache-Control", "private, max-age=3600, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    return new StreamableFile(file.stream, { type: file.mimeType, length: file.sizeBytes, disposition: "inline" });
  }
}
