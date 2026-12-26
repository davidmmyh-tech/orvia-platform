import { Module } from "@nestjs/common";
import { FilesModule } from "@/modules/core/files/files.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { AnalyticsRequests } from "./domain/analytics-requests";
import { AnalyticsWatch } from "./domain/analytics-watch";
import { ChannelAudienceReader } from "./domain/channel-audience";
import { ChannelNumbers } from "./domain/channel-numbers";
import { PostLinks } from "./domain/post-links";
import { PostPublisher } from "./domain/post-publisher";
import { SocialAnalytics } from "./domain/social-analytics";
import { SocialAccounts } from "./domain/social-accounts";

/** Public surface for other modules (they import only this file). */
export { SocialAccounts } from "./domain/social-accounts";
export { PostPublisher, type StandingPost } from "./domain/post-publisher";
export { blockerFor, CHANNEL_RULES, LATE_MINUTES, postText, PUBLISH_REASONS, PUBLISH_STATES, PUBLISHING_STUCK_MINUTES, type PublishReason, type PublishState, takesVideo } from "./domain/channel-rules";
export {
  ChannelAccountsDto,
  ChooseSocialOptionDto,
  PostPublishDto,
  PostReasonCountDto,
  PostStateCountDto,
  SetTiktokChoicesDto,
  SOCIAL_ACCOUNT_STATES,
  SocialAccountDto,
  SocialAccountsDto,
  type SocialAccountStateName,
  SocialConnectionDto,
  SocialNumbersDto,
  SocialOptionDto,
  SocialPostDto,
  SocialSignInDto,
  TiktokChoicesDto,
  TiktokOptionsDto,
} from "./domain/social.dto";
export { type LinkedPost, PostLinks, type PostLinkSource } from "./domain/post-links";
export type { StoreLink } from "./domain/post-link-rules";
export { SocialEvent } from "./domain/social.events";
export { PUBLISH_POSTS_QUEUE } from "./domain/publish-queue";
export { SocialAnalytics } from "./domain/social-analytics";
export { AnalyticsRequests, REFRESH_EVERY_MINUTES } from "./domain/analytics-requests";
export { AnalyticsWatch } from "./domain/analytics-watch";
export { FailedHistoryDto, HistoryStateCountDto, SocialAnalyticsDto } from "./domain/analytics-watch.dto";
export * from "./domain/analytics-numbers";
export { dateOf, DAY_MS, dayOf, daysBefore, HISTORY_DAYS, HISTORY_STATES, type HistoryState, metricsOf } from "./domain/analytics-rules";
export { AnalyticsEvent } from "./domain/analytics.events";
export { SOCIAL_ANALYTICS_QUEUE } from "./domain/analytics-queue";
export { socialRules } from "./retention";

/**
 * Publishing to social channels (docs/features/social-publishing.md): a workspace's connected
 * accounts, what each channel accepts, and sending each post at its time. The API connects
 * accounts and sends a post again; the worker runs the sweep (social.jobs.module.ts). And how the
 * channels do (docs/features/social-analytics.md): the worker brings each channel's past in and
 * keeps its numbers.
 */
@Module({
  imports: [FlagsModule, FilesModule, EntitlementsModule],
  providers: [SocialAccounts, PostLinks, PostPublisher, ChannelNumbers, ChannelAudienceReader, SocialAnalytics, AnalyticsRequests, AnalyticsWatch],
  exports: [SocialAccounts, PostLinks, PostPublisher, SocialAnalytics, AnalyticsRequests, AnalyticsWatch],
})
export class SocialModule {}
