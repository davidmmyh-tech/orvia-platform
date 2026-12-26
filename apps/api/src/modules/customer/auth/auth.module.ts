import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { CustomerAuthGuard, CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { BillingModule } from "@/modules/core/billing/billing.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { OnboardingModule } from "@/modules/core/onboarding/onboarding.module";
import { ConfirmPasswordController } from "./features/confirm-password/confirm-password.controller";
import { EmailChangeController } from "./features/email-change/email-change.controller";
import { EmailChangeService } from "./features/email-change/email-change.service";
import { MeController } from "./features/me/me.controller";
import { MeService } from "./features/me/me.service";
import { PasswordResetController } from "./features/password-reset/password-reset.controller";
import { PasswordResetService } from "./features/password-reset/password-reset.service";
import { ProfileController } from "./features/profile/profile.controller";
import { ProfileService } from "./domain/profile.service";
import { RegisterController } from "./features/register/register.controller";
import { RegisterService } from "./features/register/register.service";
import { SignInController } from "./features/sign-in/sign-in.controller";
import { SignInService } from "./features/sign-in/sign-in.service";
import { StartAccountController } from "./features/start-account/start-account.controller";
import { StartAccountService } from "./features/start-account/start-account.service";
import { VerifyEmailController } from "./features/verify-email/verify-email.controller";
import { VerifyEmailService } from "./features/verify-email/verify-email.service";

/** Dashboard routes for sign-up, sign-in and the signed-in person, and the guard on every customer route. */
@Module({
  imports: [CustomerAuthModule, FlagsModule, NotificationsModule, EntitlementsModule, OnboardingModule, BillingModule],
  controllers: [
    RegisterController,
    VerifyEmailController,
    SignInController,
    MeController,
    PasswordResetController,
    ConfirmPasswordController,
    EmailChangeController,
    StartAccountController,
    ProfileController,
  ],
  providers: [RegisterService, VerifyEmailService, SignInService, PasswordResetService, EmailChangeService, MeService, ProfileService, StartAccountService, { provide: APP_GUARD, useClass: CustomerAuthGuard }],
})
export class CustomerAuthFeaturesModule {}
