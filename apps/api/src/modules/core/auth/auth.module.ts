/**
 * Customer sign-in for every caller group (docs/features/customer-accounts/sign-up-and-sign-in.md):
 * the session, the guard on customer routes, link tokens, and completing a sign-up.
 */
import { Module } from "@nestjs/common";
import { PasswordHasher } from "@/common/security/password";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
export { CustomerAuthGuard } from "./domain/customer-auth.guard";
import { EmailQuota } from "./domain/email-quota";
import { DashboardLinks } from "./domain/links";
import { SignInLimiter } from "./domain/sign-in-limiter";
import { SignupCompleter } from "./domain/signup-completer";
import { SignupGate } from "./domain/signup-gate";
import { UserSessionStore } from "./domain/user-session.store";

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
export { PersonPhoneField, readPersonPhone } from "./domain/person-phone";
export { MeWorkspaceDto } from "./domain/me.dto";
export { clearCustomerSessionCookie, setCustomerSessionCookie } from "./domain/session-cookie";
export { SignInLimiter } from "./domain/sign-in-limiter";
export { UserSessionStore } from "./domain/user-session.store";
export { PasswordHasher } from "@/common/security/password";
export { customerAuthRules } from "./retention";

/**
 * Customer sign-up, sign-in, sessions and profile (docs/features/customer-accounts/sign-up-and-sign-in.md).
 * Registers the customer default-deny guard for every route outside /v1/admin.
 */
// For this module's features in the caller groups.
export { CustomerAuthEvent, type LoginFailureReason } from "./domain/auth.events";
export { EMAIL_CHANGE_TOKEN_MS, RESET_TOKEN_MS, VERIFY_TOKEN_MS } from "./domain/tokens";
export { SignupGate } from "./domain/signup-gate";
export { COUNTRY_HEADER } from "./domain/signup-country";
export { loadMe, MeDto, MeUserDto } from "./domain/me.dto";
export { openWorkspaces } from "./domain/open-workspaces";

@Module({
  imports: [FlagsModule, NotificationsModule, EntitlementsModule],
  providers: [PasswordHasher, UserSessionStore, SignInLimiter, EmailQuota, DashboardLinks, SignupGate, SignupCompleter],
  exports: [PasswordHasher, UserSessionStore, SignInLimiter, EmailQuota, DashboardLinks, SignupGate, SignupCompleter],
})
export class CustomerAuthModule {}
