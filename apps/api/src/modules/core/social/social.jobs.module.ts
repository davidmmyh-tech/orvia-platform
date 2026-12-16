import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { PUBLISH_POSTS_QUEUE } from "./domain/publish-queue";
import { PublishPostsProcessor } from "./jobs/publish-posts.processor";
import { SocialModule } from "./social.module";

/** The publishing sweep's processor. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: PUBLISH_POSTS_QUEUE }), SocialModule],
  providers: [PublishPostsProcessor],
})
export class SocialJobsModule {}
