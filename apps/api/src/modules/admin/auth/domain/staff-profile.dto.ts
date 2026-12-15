/** The signed-in staff member as the admin app reads it: name, username and role (staff-login.md). */
import { ApiProperty } from "@nestjs/swagger";
import { StaffRole } from "@/generated/prisma/enums";

export class StaffProfileDto {
  @ApiProperty({ description: "Staff id.", example: "3f0c2b8e-6a7d-4f55-9a8e-1f2b3c4d5e6f", format: "uuid" })
  id: string;

  @ApiProperty({ description: "Lowercase sign-in name.", example: "test-editor-1" })
  username: string;

  @ApiProperty({ description: "Name shown in the admin.", example: "Test Editor" })
  displayName: string;

  @ApiProperty({ description: "What the staff member may do.", enum: StaffRole, enumName: "StaffRole", example: "editor" })
  role: StaffRole;
}
