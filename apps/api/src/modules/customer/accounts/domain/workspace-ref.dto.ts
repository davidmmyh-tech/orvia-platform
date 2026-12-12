import { ApiProperty } from "@nestjs/swagger";

/** A workspace named in a member, invite or invite preview. */
export class WorkspaceRefDto {
  @ApiProperty({ format: "uuid", example: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e" })
  id: string;

  @ApiProperty({ example: "Test Business 1" })
  name: string;
}
