/** A feature flag as the API answers it, and the body that sets one (feature-flags-and-audit.md). */
import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean } from "class-validator";
import { FLAG_KEYS, type FlagKey } from "./flag-registry";
import type { FlagState } from "./feature-flags";

export class FlagDto {
  @ApiProperty({ enum: FLAG_KEYS, enumName: "FlagKey", description: "The admin translates it to a name and description.", example: "customer_signup" })
  key: FlagKey;

  @ApiProperty({ example: false }) enabled: boolean;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Null until first switched." })
  updatedAt: string | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The staff member who last switched it." })
  updatedById: string | null;
}

export const toFlag = (flag: FlagState): FlagDto => ({ ...flag, updatedAt: flag.updatedAt?.toISOString() ?? null });

export class SetFlagDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  enabled: boolean;
}
