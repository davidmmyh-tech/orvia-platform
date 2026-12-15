/** Validation shared by the bodies that carry workspaces: a list of workspace ids, and a workspace's name. */
import { applyDecorators } from "@nestjs/common";
import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsString, IsUUID, Matches, MaxLength, MinLength } from "class-validator";

/** The workspaces given: at least one, each once. */
export const WorkspaceIdsField = (description: string) =>
  applyDecorators(
    ApiProperty({ description, type: [String], format: "uuid", minItems: 1, maxItems: 100, example: ["5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e"] }),
    IsArray(),
    ArrayMinSize(1),
    ArrayMaxSize(100),
    ArrayUnique(),
    IsUUID("all", { each: true }),
  );

/** A workspace's name: 1 to 80 characters, trimmed by the service. */
export const WorkspaceNameField = () =>
  applyDecorators(ApiProperty({ example: "Test Business 2", minLength: 1, maxLength: 80 }), IsString(), MinLength(1), MaxLength(80), Matches(/\S/));
