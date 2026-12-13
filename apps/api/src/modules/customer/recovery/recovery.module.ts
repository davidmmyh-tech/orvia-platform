import { Module } from "@nestjs/common";
import { FlagsModule } from "../../admin/flags/flags.module";
import { CustomerAuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { AccountRecoveries } from "./domain/account-recoveries";
import { CancelRecoveryController } from "./features/cancel-recovery/cancel-recovery.controller";
import { RequestRecoveryController } from "./features/request-recovery/request-recovery.controller";

export { recoveryRules } from "./retention";

/** Public surface for other modules (they import only this file). */
export { AccountRecoveries, approvableAt, RECOVERY_LINKS_PER_WEEK } from "./domain/account-recoveries";
export { answersOf, RECOVERY_QUESTIONS, type RecoveryAnswers } from "./domain/recovery-answers";

/**
 * Lost owner recovery (docs/features/customer-accounts/admin-views-bounces-and-recovery.md).
 * Customers ask and confirm here; staff link, approve and reject from the admin (modules/admin/users).
 */
@Module({
  imports: [CustomerAuthModule, FlagsModule, NotificationsModule],
  controllers: [RequestRecoveryController, CancelRecoveryController],
  providers: [AccountRecoveries],
  exports: [AccountRecoveries],
})
export class RecoveryModule {}
