import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { SocialModule } from "@/modules/core/social/social.module";
import { SocialAccountsController } from "./features/accounts/social-accounts.controller";
import { SocialWebhookController } from "./features/social-webhook/social-webhook.controller";

/** Dashboard routes for a workspace's social accounts, and the social provider's webhook. Sending a post again is with the posts (customer/team). */
@Module({
  imports: [SocialModule, AccountsModule, CustomerAuthModule],
  controllers: [SocialAccountsController, SocialWebhookController],
})
export class CustomerSocialModule {}
