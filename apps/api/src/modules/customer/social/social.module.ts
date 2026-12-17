import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { SocialModule } from "@/modules/core/social/social.module";
import { AnalyticsController } from "./features/analytics/analytics.controller";
import { AnalyticsAudienceService } from "./features/analytics/analytics-audience.service";
import { AnalyticsCampaignsService } from "./features/analytics/analytics-campaigns.service";
import { AnalyticsOverviewService } from "./features/analytics/analytics-overview.service";
import { AnalyticsPostsService } from "./features/analytics/analytics-posts.service";
import { AnalyticsScope } from "./features/analytics/analytics-scope.service";
import { PostCommentsService } from "./features/analytics/post-comments.service";
import { SocialAccountsController } from "./features/accounts/social-accounts.controller";
import { SocialWebhookController } from "./features/social-webhook/social-webhook.controller";

/** Dashboard routes for a workspace's social accounts and its analytics, and the social provider's webhook. Sending a post again is with the posts (customer/team). */
@Module({
  imports: [SocialModule, AccountsModule, CustomerAuthModule],
  controllers: [SocialAccountsController, AnalyticsController, SocialWebhookController],
  providers: [AnalyticsScope, AnalyticsOverviewService, AnalyticsPostsService, AnalyticsCampaignsService, AnalyticsAudienceService, PostCommentsService],
})
export class CustomerSocialModule {}
