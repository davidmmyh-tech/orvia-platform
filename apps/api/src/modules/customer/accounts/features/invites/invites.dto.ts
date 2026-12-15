/** What inviting someone takes, and an open invite as the API answers it (members-and-workspaces.md). */
import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, MaxLength } from "class-validator";
import { WorkspaceIdsField, WorkspaceRefDto } from "@/modules/core/accounts/accounts.module";

export class CreateInviteDto {
  @ApiProperty({ description: "Stored lowercase and trimmed.", example: "member@example.test", maxLength: 254 })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsEmail()
  @MaxLength(254)
  email: string;

  @WorkspaceIdsField("The workspaces the person opens once they join.")
  workspaceIds: string[];
}

export class InviteDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "member@example.test" })
  email: string;

  @ApiProperty({ type: [WorkspaceRefDto] })
  workspaces: WorkspaceRefDto[];

  @ApiProperty({ nullable: true, type: String, description: "Who sent it; null once they left the account.", example: "Test Owner" })
  invitedByName: string | null;

  @ApiProperty({ format: "date-time" })
  expiresAt: string;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}
