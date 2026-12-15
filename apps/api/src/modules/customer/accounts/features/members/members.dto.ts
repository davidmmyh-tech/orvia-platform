/**
 * A member as the API answers it, and the bodies that set a role and a member's workspaces
 * (members-and-workspaces.md).
 */
import { ApiProperty } from "@nestjs/swagger";
import { IsIn } from "class-validator";
import { AccountRole } from "@/generated/prisma/enums";
import { WorkspaceIdsField, WorkspaceRefDto } from "@/modules/core/accounts/accounts.module";

export class MemberDto {
  @ApiProperty({ format: "uuid", description: "The membership's id (not the user's).", example: "2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f" })
  id: string;

  @ApiProperty({ example: "Test Member" })
  name: string;

  @ApiProperty({ description: "Lowercase.", example: "member@example.test" })
  email: string;

  @ApiProperty({ enum: AccountRole, enumName: "AccountRole", example: "member" })
  role: AccountRole;

  @ApiProperty({ type: [WorkspaceRefDto], description: "The workspaces they open: every workspace for the owner and admins." })
  workspaces: WorkspaceRefDto[];

  @ApiProperty({ format: "date-time" })
  joinedAt: string;
}

export class SetRoleDto {
  @ApiProperty({ enum: ["admin", "member"], description: "The new role. Nobody becomes the owner: each account has the one who signed up." })
  @IsIn(["admin", "member"])
  role: "admin" | "member";
}

export class SetAccessDto {
  @WorkspaceIdsField("Every workspace the member may open from now on: replaces the current list.")
  workspaceIds: string[];
}
