import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { Onboarding } from "./domain/onboarding";

/** Public surface for other modules (they import only this file). */
export { Onboarding } from "./domain/onboarding";
export { AccountOnboardingDto, OnboardingDto, OnboardingStepDto, OnboardingSummaryDto } from "./domain/onboarding.dto";
export { ONBOARDING_STEPS, type OnboardingStep } from "./domain/onboarding-rules";

/**
 * A new account's onboarding (docs/features/onboarding.md). It reads the brief, the brand and the
 * store's rows directly, as facts already kept by their modules (`ready_at`, `set_up_at`).
 */
@Module({
  imports: [FlagsModule],
  providers: [Onboarding],
  exports: [Onboarding],
})
export class OnboardingModule {}
