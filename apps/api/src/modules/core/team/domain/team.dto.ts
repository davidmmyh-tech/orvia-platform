/** What the team routes answer (docs/features/team-roles.md, Routes). */
import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean } from "class-validator";
import { ROLE_ABILITIES, ROLE_IDS, ROLE_TEAMS, type RoleAbility, type RoleId, type RoleTeam } from "./roles";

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

  @ApiProperty({ enum: ROLE_TEAMS, enumName: "RoleTeam", description: "The team the role belongs to." })
  team: RoleTeam;

  @ApiProperty({
    enum: ROLE_ABILITIES,
    enumName: "RoleAbility",
    isArray: true,
    description: "What the role can do; the apps offer only that. `lead_chat`: it is the voice of every campaign's chat, so a talk with it about a campaign is that chat. `plan_tasks`: a plan may give it tasks. `direct_work`: it is asked for work from its own page. `talk`: it can be talked to alone.",
  })
  abilities: RoleAbility[];

  @ApiProperty({ type: RoleTasksDto, description: "Its tasks that have not ended, counted by where they are." })
  tasks: RoleTasksDto;

  @ApiProperty({ type: Boolean, nullable: true, description: "Whether its drafts are approved as soon as they are ready, in the name of who switched it on (`team_setAutoApprove`). Null: the role cannot have it (the Product designer: its approval asks for a paid full model)." })
  autoApprove: boolean | null;
}

export class TeamDto {
  @ApiProperty({ type: [TeamRoleDto], description: "Every role, in the order they are shown." })
  roles: TeamRoleDto[];
}

export class SetAutoApproveDto {
  @ApiProperty({ description: "On: the role's drafts are approved as soon as they are ready. For the Social manager that means its posts go on the calendar and out at their time with no one looking." })
  @IsBoolean()
  on: boolean;
}
