/** What the team routes answer (docs/features/team-roles.md, Routes). */
import { ApiProperty } from "@nestjs/swagger";
import { ROLE_IDS, type RoleId } from "./roles";

export class RoleTasksDto {
  @ApiProperty({ description: "Drafts waiting for a person to approve them or ask for changes.", example: 2 })
  inReview: number;

  @ApiProperty({ description: "Being made now.", example: 1 })
  working: number;

  @ApiProperty({ description: "Ready and in line, changes asked for included.", example: 0 })
  queued: number;

  @ApiProperty({ description: "Waiting for another task's draft to be approved.", example: 1 })
  waiting: number;

  @ApiProperty({ description: "Failed: a person can run them again from the campaign's plan.", example: 0 })
  failed: number;
}

export class TeamRoleDto {
  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId", description: "The apps hold each role's name and summary under this id." })
  id: RoleId;

  @ApiProperty({ description: "It is on the workspace's team: every role is, until someone lets it go." })
  hired: boolean;

  @ApiProperty({ type: RoleTasksDto, description: "Its tasks that have not ended, counted by where they are." })
  tasks: RoleTasksDto;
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

  @ApiProperty({ description: "Workspaces that have it on the team.", example: 12 })
  workspaces: number;
}
