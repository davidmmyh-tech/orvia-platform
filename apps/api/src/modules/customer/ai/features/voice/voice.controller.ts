import { Controller, HttpCode, HttpStatus, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiBody, ApiConsumes, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiPayloadTooLargeResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse, ApiUnprocessableEntityResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { VoiceMessages, VoiceTextDto } from "@/modules/core/ai/ai.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { type UploadedBytes, UploadInterceptor } from "@/modules/core/files/files.module";

/** Speaking instead of typing (docs/features/ai-and-chat.md, Speaking). Everyone who can open the workspace. */
@ApiTags("chat")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/chat/voice")
export class VoiceController {
  constructor(private readonly voice: VoiceMessages) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  // Two a minute, all hour long, is more than a person speaks.
  @Throttle({ default: { limit: 120, ttl: 60 * 60 * 1000 } })
  @UseInterceptors(UploadInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiBody({ schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary" } } } })
  @ApiOperation({
    operationId: "chat_voice",
    summary: "Write a spoken message down",
    description: "One recording as `multipart/form-data`, up to 2 minutes and 4 MB: WebM, MP4, Ogg, WAV or MP3, told by its content. Answers the words, in the language they were said in; nothing is sent to the chat. Charged by its length, nothing when it fails. The recording is not kept.",
  })
  @ApiDataResponse(VoiceTextDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: no file, or not a recording." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`ai_chat_closed` (flag `ai_chat` off), `credits_exhausted`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`." })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: "`voice_too_long`, or `file_too_large` over the size any upload may have." })
  @ApiUnprocessableEntityResponse({ type: ErrorResponse, description: "`voice_not_heard`: no words in it." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`: no model is chosen for it, or it could not be written down." })
  read(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @UploadedFile() file: UploadedBytes | undefined): Promise<VoiceTextDto> {
    return this.voice.read(caller, user.id, file?.buffer);
  }
}
