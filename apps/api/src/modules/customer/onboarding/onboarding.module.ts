import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { OnboardingModule } from "@/modules/core/onboarding/onboarding.module";
import { OnboardingController } from "./features/onboarding/onboarding.controller";

/** Dashboard routes for a new account's onboarding. */
@Module({
  imports: [OnboardingModule, AccountsModule, CustomerAuthModule],
  controllers: [OnboardingController],
})
export class CustomerOnboardingModule {}
