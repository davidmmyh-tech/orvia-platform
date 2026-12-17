import { Module } from "@nestjs/common";
import { SocialModule } from "@/modules/core/social/social.module";
import { SocialAnalyticsController } from "./features/social-analytics/social-analytics.controller";
import { SocialNumbersController } from "./features/social-numbers/social-numbers.controller";

/** Staff's view of social publishing (docs/features/social-publishing.md): numbers, and sending a failed post again; and of social analytics (docs/features/social-analytics.md): numbers, and bringing a failed history in again. The kill switch of both is the `social_publishing` flag. */
@Module({
  imports: [SocialModule],
  controllers: [SocialNumbersController, SocialAnalyticsController],
})
export class AdminSocialModule {}
