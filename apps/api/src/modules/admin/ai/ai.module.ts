import { Module } from "@nestjs/common";
import { AiSettings } from "./domain/ai-settings";
import { AiSettingsController } from "./features/ai-settings/ai-settings.controller";

export { adminAiRules } from "./retention";

/** Staff's AI controls (docs/features/ai-and-chat.md): the settings and the numbers. The kill switch is the `ai_chat` flag. */
@Module({
  controllers: [AiSettingsController],
  providers: [AiSettings],
})
export class AdminAiModule {}
