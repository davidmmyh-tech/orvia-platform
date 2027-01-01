/** A workspace's own skills as the API takes and answers them (docs/features/skills.md). */
import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsString, MaxLength } from "class-validator";
import { ROLE_IDS, type RoleId } from "./roles";
import { SKILL_NAME_MAX, SKILL_ROLES, SKILL_TEXT_MAX, SKILLS_MAX } from "./skill-rules";

export class SaveSkillDto {
  @ApiProperty({ maxLength: SKILL_NAME_MAX, example: "Short posts", description: "What the person calls it. Trimmed; needed." })
  @IsString()
  @MaxLength(SKILL_NAME_MAX * 4)
  name!: string;

  @ApiProperty({ maxLength: SKILL_TEXT_MAX, example: "Posts are two lines at most, with no emoji.", description: "The skill itself, in the person's own words, told to the roles as written. Trimmed; needed." })
  @IsString()
  @MaxLength(SKILL_TEXT_MAX * 4)
  text!: string;

  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId", isArray: true, example: ["social"], description: "The roles told this skill, each one of `forRoles`. Empty: every role of the team." })
  @IsArray()
  @ArrayMaxSize(ROLE_IDS.length)
  @IsIn(SKILL_ROLES, { each: true })
  roles!: RoleId[];

  @ApiProperty({ description: "Off: kept, and told to nobody." })
  @IsBoolean()
  enabled!: boolean;
}

export class SkillDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "Short posts" })
  name!: string;

  @ApiProperty({ example: "Posts are two lines at most, with no emoji." })
  text!: string;

  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId", isArray: true, description: "The roles told this skill. Empty: every role of the team." })
  roles!: RoleId[];

  @ApiProperty({ description: "Off: kept, and told to nobody." })
  enabled!: boolean;

  @ApiProperty({ type: String, format: "date-time" })
  updatedAt!: Date;
}

export class SkillsDto {
  @ApiProperty({ type: [SkillDto], description: "Oldest first: the order the roles are told them in." })
  skills!: SkillDto[];

  @ApiProperty({ example: SKILLS_MAX, description: "The most skills a workspace keeps." })
  max!: number;

  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId", isArray: true, example: SKILL_ROLES, description: "The roles a skill can be for: every role that writes." })
  forRoles!: RoleId[];

  @ApiProperty({ description: "Whether this person may add, change and remove them: the owner and admins." })
  canEdit!: boolean;
}
