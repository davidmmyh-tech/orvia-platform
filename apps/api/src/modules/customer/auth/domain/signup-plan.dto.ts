/** A package and period chosen on the landing before signing up: taken by sign-up, answered by the link (sign-up-and-sign-in.md, A plan chosen first). */
import { ApiProperty } from "@nestjs/swagger";
import { IsIn, Matches } from "class-validator";
import { BillingPeriod } from "@/generated/prisma/enums";
import { PACKAGE_KEY_PATTERN } from "@/modules/core/packages/packages.module";

export class SignupPlanDto {
  @ApiProperty({ description: "The package's key, as the landing's pricing cards give it.", example: "starter", pattern: PACKAGE_KEY_PATTERN.source })
  @Matches(PACKAGE_KEY_PATTERN)
  packageKey: string;

  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod", example: "month_1" })
  @IsIn(Object.values(BillingPeriod))
  period: BillingPeriod;
}
