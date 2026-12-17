import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { SOCIAL_ANALYTICS_QUEUE } from "./domain/analytics-queue";
import { PUBLISH_POSTS_QUEUE } from "./domain/publish-queue";
import { PublishPostsProcessor } from "./jobs/publish-posts.processor";
import { SocialAnalyticsProcessor } from "./jobs/social-analytics.processor";
import { SocialModule } from "./social.module";

/** The processors of the publishing sweep and of the analytics sweep. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: PUBLISH_POSTS_QUEUE }, { name: SOCIAL_ANALYTICS_QUEUE }), SocialModule],
  providers: [PublishPostsProcessor, SocialAnalyticsProcessor],
})
export class SocialJobsModule {}
