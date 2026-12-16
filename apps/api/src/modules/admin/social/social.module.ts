import { Module } from "@nestjs/common";
import { SocialModule } from "@/modules/core/social/social.module";
import { SocialNumbersController } from "./features/social-numbers/social-numbers.controller";

/** Staff's view of social publishing (docs/features/social-publishing.md): numbers, and sending a failed post again. The kill switch is the `social_publishing` flag. */
@Module({
  imports: [SocialModule],
  controllers: [SocialNumbersController],
})
export class AdminSocialModule {}
