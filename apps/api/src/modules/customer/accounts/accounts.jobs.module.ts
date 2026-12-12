import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { FlagsModule } from "../../admin/flags/flags.module";
import { CustomerAuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { AccountDeletions } from "./domain/account-deletions";
import { AccountLifecycle } from "./domain/account-lifecycle";
import { PURGE_DELETED_QUEUE, PurgeDeletedProcessor } from "./jobs/purge-deleted.processor";

/** Public surface, for tests. */
export { PURGE_DELETED_QUEUE, PurgeDeletedProcessor } from "./jobs/purge-deleted.processor";

/** Accounts' scheduled jobs. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: PURGE_DELETED_QUEUE }), CustomerAuthModule, FlagsModule, NotificationsModule],
  providers: [AccountDeletions, AccountLifecycle, PurgeDeletedProcessor],
})
export class AccountsJobsModule {}
