/**
 * Lost owner recovery (docs/features/customer-accounts/admin-views-bounces-and-recovery.md): requests,
 * linking one to an account, approving and rejecting.
 */
import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { AccountRecoveries } from "./domain/account-recoveries";

export { recoveryRules } from "./retention";

/** Public surface for other modules (they import only this file). */
export { AccountRecoveries, approvableAt, RECOVERY_LINKS_PER_WEEK } from "./domain/account-recoveries";
export { answersOf, RECOVERY_QUESTIONS, type RecoveryAnswers } from "./domain/recovery-answers";

/**
 * Lost owner recovery (docs/features/customer-accounts/admin-views-bounces-and-recovery.md).
 * Customers ask and confirm here; staff link, approve and reject from the admin (modules/admin/users).
 */
// For this module's features in the caller groups.
export { RecoveryAnswersDto } from "./domain/recovery-answers";

@Module({
  imports: [CustomerAuthModule, FlagsModule, NotificationsModule],
  providers: [AccountRecoveries],
  exports: [AccountRecoveries],
})
export class RecoveryModule {}
