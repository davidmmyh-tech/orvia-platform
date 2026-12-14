import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { PasswordHasher } from "../../../common/security/password";
import { FlagsModule } from "../../admin/flags/flags.module";
import { EntitlementsModule } from "../entitlements/entitlements.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { CustomerAuthGuard } from "./domain/customer-auth.guard";
import { EmailQuota } from "./domain/email-quota";
import { DashboardLinks } from "./domain/links";
import { SignInLimiter } from "./domain/sign-in-limiter";
import { SignupCompleter } from "./domain/signup-completer";
import { SignupGate } from "./domain/signup-gate";
import { UserSessionStore } from "./domain/user-session.store";
import { ConfirmPasswordController } from "./features/confirm-password/confirm-password.controller";
import { EmailChangeController } from "./features/email-change/email-change.controller";
import { EmailChangeService } from "./features/email-change/email-change.service";
import { MeController } from "./features/me/me.controller";
import { PasswordResetController } from "./features/password-reset/password-reset.controller";
import { PasswordResetService } from "./features/password-reset/password-reset.service";
import { ProfileController } from "./features/profile/profile.controller";
import { StartAccountController } from "./features/start-account/start-account.controller";
import { RegisterController } from "./features/register/register.controller";
import { RegisterService } from "./features/register/register.service";
import { SignInController } from "./features/sign-in/sign-in.controller";
import { SignInService } from "./features/sign-in/sign-in.service";
import { VerifyEmailController } from "./features/verify-email/verify-email.controller";
import { VerifyEmailService } from "./features/verify-email/verify-email.service";

/** Public surface for other modules (they import only this file). */
export type { AuthenticatedUser } from "./domain/authenticated-user";
export { CurrentUser } from "./domain/decorators";
export { assertRecentPassword, REAUTH_WINDOW_MS } from "./domain/recent-password";
export { type CompletedSignup, SignupCompleter } from "./domain/signup-completer";
export { normalizeEmail } from "./domain/email";
export { CUSTOMER_SESSION_COOKIE } from "./domain/session-cookie";
export { delayAfter, FREE_FAILURES, PAIR_BLOCK_FAILURES, PAIR_BLOCK_MS } from "./domain/sign-in-limiter";
export { EMAILS_PER_HOUR, EmailQuota } from "./domain/email-quota";
export { DashboardLinks } from "./domain/links";
export { invalidCredentials, tokenInvalid } from "./domain/errors";
export { hashToken, INVITE_TOKEN_MS, looksLikeToken, newToken } from "./domain/tokens";
export { CurrentPasswordField, NewPasswordField, TokenField } from "./domain/password-fields";
export { MeWorkspaceDto } from "./domain/me.dto";
export { clearCustomerSessionCookie, setCustomerSessionCookie } from "./domain/session-cookie";
export { SignInLimiter } from "./domain/sign-in-limiter";
export { UserSessionStore } from "./domain/user-session.store";
export { PasswordHasher } from "../../../common/security/password";
export { customerAuthRules } from "./retention";

/**
 * Customer sign-up, sign-in, sessions and profile (docs/features/customer-accounts/sign-up-and-sign-in.md).
 * Registers the customer default-deny guard for every route outside /v1/admin.
 */
@Module({
  imports: [FlagsModule, NotificationsModule, EntitlementsModule],
  controllers: [
    RegisterController,
    VerifyEmailController,
    SignInController,
    MeController,
    PasswordResetController,
    ConfirmPasswordController,
    // Static paths (`me/email`) before `me`.
    EmailChangeController,
    StartAccountController,
    ProfileController,
  ],
  providers: [
    PasswordHasher,
    UserSessionStore,
    SignInLimiter,
    EmailQuota,
    DashboardLinks,
    SignupGate,
    SignupCompleter,
    RegisterService,
    VerifyEmailService,
    SignInService,
    PasswordResetService,
    EmailChangeService,
    { provide: APP_GUARD, useClass: CustomerAuthGuard },
  ],
  exports: [SignupCompleter, PasswordHasher, UserSessionStore, SignInLimiter, EmailQuota, DashboardLinks],
})
export class CustomerAuthModule {}
