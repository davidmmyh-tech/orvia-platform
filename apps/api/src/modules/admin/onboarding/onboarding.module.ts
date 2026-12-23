import { Module } from "@nestjs/common";
import { OnboardingModule } from "@/modules/core/onboarding/onboarding.module";
import { StaffOnboardingController } from "./features/onboarding/onboarding.controller";

/** Admin routes for onboarding: its numbers, and skipping it for an account. */
@Module({
  imports: [OnboardingModule],
  controllers: [StaffOnboardingController],
})
export class AdminOnboardingModule {}
