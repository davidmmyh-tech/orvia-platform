import { Module } from "@nestjs/common";
import { AiModule } from "../../customer/ai/ai.module";
import { AiSettings } from "./domain/ai-settings";
import { AiSettingsController } from "./features/ai-settings/ai-settings.controller";

export { adminAiRules } from "./retention";

/** Staff's AI controls (docs/features/ai-and-chat.md): the settings and the numbers. The kill switch is the `ai_chat` flag. */
@Module({
  imports: [AiModule],
  controllers: [AiSettingsController],
  providers: [AiSettings],
})
export class AdminAiModule {}
