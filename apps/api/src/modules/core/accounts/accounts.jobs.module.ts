import { Module } from "@nestjs/common";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { AccountDeletions } from "./domain/account-deletions";
import { AccountLifecycle } from "./domain/account-lifecycle";

/**
 * What the worker needs of accounts: the purge of deleted accounts. It has no job of its own;
 * the daily retention run starts it through the rule `accounts.purge` (retention.ts).
 */
@Module({
  imports: [CustomerAuthModule, FlagsModule, NotificationsModule, EntitlementsModule],
  providers: [AccountDeletions, AccountLifecycle],
})
export class AccountsJobsModule {}
