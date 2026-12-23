import { Module } from "@nestjs/common";
import { SupportModule } from "@/modules/core/support/support.module";
import { HelpController } from "./features/help/help.controller";

/** The dashboard's way to Orvistra's support (docs/features/support-chat.md). */
@Module({
  imports: [SupportModule],
  controllers: [HelpController],
})
export class CustomerSupportModule {}
