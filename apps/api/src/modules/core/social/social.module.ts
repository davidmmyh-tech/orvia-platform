import { Module } from "@nestjs/common";
import { FilesModule } from "@/modules/core/files/files.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { PostPublisher } from "./domain/post-publisher";
import { SocialAccounts } from "./domain/social-accounts";

/** Public surface for other modules (they import only this file). */
export { SocialAccounts } from "./domain/social-accounts";
export { PostPublisher, type StandingPost } from "./domain/post-publisher";
export { blockerFor, CHANNEL_RULES, LATE_MINUTES, postText, PUBLISH_REASONS, PUBLISH_STATES, PUBLISHING_STUCK_MINUTES, type PublishReason, type PublishState } from "./domain/channel-rules";
export {
  ChannelAccountsDto,
  ChooseSocialOptionDto,
  PostPublishDto,
  PostReasonCountDto,
  PostStateCountDto,
  SetTiktokChoicesDto,
  SocialAccountDto,
  SocialAccountsDto,
  SocialConnectionDto,
  SocialNumbersDto,
  SocialOptionDto,
  SocialPostDto,
  SocialSignInDto,
  TiktokChoicesDto,
  TiktokOptionsDto,
} from "./domain/social.dto";
export { SocialEvent } from "./domain/social.events";
export { PUBLISH_POSTS_QUEUE } from "./domain/publish-queue";
export { socialRules } from "./retention";

/**
 * Publishing to social channels (docs/features/social-publishing.md): a workspace's connected
 * accounts, what each channel accepts, and sending each post at its time. The API connects
 * accounts and sends a post again; the worker runs the sweep (social.jobs.module.ts).
 */
@Module({
  imports: [FlagsModule, FilesModule],
  providers: [SocialAccounts, PostPublisher],
  exports: [SocialAccounts, PostPublisher],
})
export class SocialModule {}
