import { HttpStatus, Injectable } from "@nestjs/common";
import { ApiProperty } from "@nestjs/swagger";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { CHAT_ROLE } from "./chat-rules";
import { MediaRunner } from "./media-runner";
import { VOICE_BYTES_MAX, VOICE_SECONDS_MAX, voiceTypeOf } from "./voice-rules";

/** The AI action of a spoken message, in the ledger. */
export const VOICE_ACTION = "chat.voice";

export class VoiceTextDto {
  @ApiProperty({ description: "What was said, in the language it was said in. The person reads it in the message box and sends it.", example: "Make me three posts about the new bags" })
  text: string;

  @ApiProperty({ description: "The credits writing it down used.", example: 1 })
  credits: number;
}

/** Speaking instead of typing (docs/features/ai-and-chat.md, Speaking): a recording becomes text for the message box. Nothing is sent and the recording is not kept. */
@Injectable()
export class VoiceMessages {
  constructor(
    private readonly media: MediaRunner,
    private readonly flags: FeatureFlags,
  ) {}

  async read(caller: Membership, userId: string, bytes: Buffer | undefined): Promise<VoiceTextDto> {
    if (!(await this.flags.isEnabled("ai_chat"))) throw new AppException(ErrorCode.ai_chat_closed, HttpStatus.FORBIDDEN, "Chat is off (flag ai_chat)");
    if (!bytes?.length) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "A recording is needed", [{ field: "file", rule: "isNotEmpty" }]);
    if (bytes.length > VOICE_BYTES_MAX) throw new AppException(ErrorCode.voice_too_long, HttpStatus.PAYLOAD_TOO_LARGE, "The recording is too large");
    const mimeType = voiceTypeOf(bytes);
    if (!mimeType) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The file is not a recording", [{ field: "file", rule: "isAudio" }]);
    const { text, credits } = await this.media.transcribe({ accountId: caller.accountId, workspaceId: caller.workspaceId!, userId, action: VOICE_ACTION, role: CHAT_ROLE, audio: { bytes, mimeType }, secondsMax: VOICE_SECONDS_MAX });
    if (text === "") throw new AppException(ErrorCode.voice_not_heard, HttpStatus.UNPROCESSABLE_ENTITY, "No words were heard in the recording");
    return { text, credits };
  }
}
