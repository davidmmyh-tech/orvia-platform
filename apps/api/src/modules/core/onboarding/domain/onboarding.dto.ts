import { ApiProperty } from "@nestjs/swagger";
import { ONBOARDING_STEPS, type OnboardingStep } from "./onboarding-rules";

export class OnboardingStepDto {
  @ApiProperty({ enum: ONBOARDING_STEPS, enumName: "OnboardingStep", example: "brief" }) key: OnboardingStep;
  @ApiProperty({ description: "Worked out from the data: the brief's required sections, a main logo and colour, the store's address saved; the team step once Continue was pressed." }) done: boolean;
}

/** An account's onboarding while it lasts (docs/features/onboarding.md). */
export class OnboardingDto {
  @ApiProperty({ format: "uuid", description: "The workspace it sets up: the account's first." }) workspaceId: string;
  @ApiProperty({ type: [OnboardingStepDto], description: "In order. A step whose feature is off is left out." }) steps: OnboardingStepDto[];
  @ApiProperty({ enum: ONBOARDING_STEPS, enumName: "OnboardingStep", nullable: true, description: "The first step not done; null when Finish is all that is left." }) next: OnboardingStep | null;
}

export const ACCOUNT_ONBOARDING_STATES = ["not_required", "onboarding", "finished"] as const;

/** One account's onboarding, for staff. */
export class AccountOnboardingDto {
  @ApiProperty({ enum: ACCOUNT_ONBOARDING_STATES, enumName: "AccountOnboardingState", description: "`not_required`: opened before onboarding, or its workspace is gone. Read as it is stored: the flag being off does not change it." })
  state: (typeof ACCOUNT_ONBOARDING_STATES)[number];
  @ApiProperty({ type: OnboardingDto, nullable: true, description: "While onboarding: its steps and the next one." }) onboarding: OnboardingDto | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) startedAt: Date | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Finished, or skipped by staff." }) onboardedAt: Date | null;
}

export class OnboardingSummaryDto {
  @ApiProperty({ description: "Accounts held to onboarding now." }) onboarding: number;
  @ApiProperty({ description: "Of those, how many wait at each step (the step they are on).", type: "object", additionalProperties: { type: "number" }, example: { team: 1, brief: 4, brand: 2, store: 1, finish: 0 } })
  atStep: Record<OnboardingStep | "finish", number>;
  @ApiProperty({ description: "Finished or skipped in the last 7 days." }) finishedLast7Days: number;
  @ApiProperty({ type: Number, nullable: true, description: "Median minutes from sign-up to finish, over the last 30 days; null with none." }) medianMinutes: number | null;
  @ApiProperty({ description: "False while the `onboarding` flag is off: nobody is held." }) flagOn: boolean;
}
