import { Module } from "@nestjs/common";
import { FlagsModule } from "../../admin/flags/flags.module";
import { CustomerAuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { AccountDeletions } from "./domain/account-deletions";
import { AccountLifecycle } from "./domain/account-lifecycle";

/**
 * What the worker needs of accounts: the purge of deleted accounts. It has no job of its own;
 * the daily retention run starts it through the rule `accounts.purge` (retention.ts).
 */
@Module({
  imports: [CustomerAuthModule, FlagsModule, NotificationsModule],
  providers: [AccountDeletions, AccountLifecycle],
})
export class AccountsJobsModule {}
