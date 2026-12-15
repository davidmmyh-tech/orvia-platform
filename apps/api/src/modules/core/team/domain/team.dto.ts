/** What the team routes answer (docs/features/team-roles.md, Routes). */
import { ApiProperty } from "@nestjs/swagger";
import { ROLE_IDS, type RoleId } from "./roles";

export class TeamRoleDto {
  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId", description: "The apps hold each role's name and summary under this id." })
  id: RoleId;

  @ApiProperty({ description: "The workspace hired it." })
  hired: boolean;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Since when. Null while not hired." })
  hiredAt: Date | null;

  @ApiProperty({ type: String, nullable: true, description: "Who hired it. Null while not hired, and once that person is deleted.", example: "Test Owner" })
  hiredByName: string | null;
}

export class TeamDto {
  @ApiProperty({ description: "The caller may hire and let go: the account's owner and admins." })
  canHire: boolean;

  @ApiProperty({ type: [TeamRoleDto], description: "Every role, in the order they are shown." })
  roles: TeamRoleDto[];
}

export class TeamRoleCountDto {
  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId" })
  role: RoleId;

  @ApiProperty({ description: "Workspaces that hired it.", example: 12 })
  workspaces: number;
}
