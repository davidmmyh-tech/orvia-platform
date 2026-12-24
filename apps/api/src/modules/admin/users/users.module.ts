import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { RecoveryModule } from "@/modules/core/recovery/recovery.module";
import { CustomerAccounts } from "./domain/customer-accounts";
import { PendingSignups } from "./domain/pending-signups";
import { RecoveryRequests } from "./domain/recovery-requests";
import { CustomerAccountsController } from "./features/customer-accounts/customer-accounts.controller";
import { EmailSuppressionsController } from "./features/email-suppressions/email-suppressions.controller";
import { ListPendingSignupsController } from "./features/list-pending-signups/list-pending-signups.controller";
import { RecoveryRequestsController } from "./features/recovery-requests/recovery-requests.controller";
import { VerifyPendingSignupController } from "./features/verify-pending-signup/verify-pending-signup.controller";

/**
 * Staff views of customers. Part A: pending sign-ups, verified by hand (sign-up-and-sign-in.md).
 * Part D: accounts, suspension, owner recovery and email suppressions (admin-views-bounces-and-recovery.md).
 */
@Module({
  imports: [AccountsModule, CustomerAuthModule, NotificationsModule, RecoveryModule],
  controllers: [ListPendingSignupsController, VerifyPendingSignupController, CustomerAccountsController, RecoveryRequestsController, EmailSuppressionsController],
  providers: [CustomerAccounts, PendingSignups, RecoveryRequests],
})
export class UsersModule {}
