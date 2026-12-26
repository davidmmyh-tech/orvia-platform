/**
 * The body of a route that takes a link's token, and what a verified sign-up answers
 * (sign-up-and-sign-in.md).
 */
import { ApiProperty } from "@nestjs/swagger";
import { TokenField } from "@/modules/core/auth/auth.module";
import { PlanChoiceDto } from "@/modules/core/packages/packages.module";

export class TokenDto {
  @TokenField()
  token: string;
}

export class VerifiedDto {
  @ApiProperty({ description: "The new workspace, to open first.", format: "uuid", example: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e" })
  workspaceId: string;

  @ApiProperty({ description: "The new account.", format: "uuid", example: "4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d" })
  accountId: string;

  @ApiProperty({ type: PlanChoiceDto, nullable: true, description: "The package and period chosen on the landing: open paying for them. Null: none chosen." })
  plan: PlanChoiceDto | null;
}
