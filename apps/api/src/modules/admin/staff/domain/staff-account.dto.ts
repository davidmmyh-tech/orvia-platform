import { ApiProperty } from "@nestjs/swagger";
import { StaffRole } from "../../../../generated/prisma/enums";
import type { StaffUser } from "../../../../generated/prisma/client";

/** A staff account as the Staff page shows it. Never includes the password hash. */
export class StaffAccountDto {
  @ApiProperty({ description: "Staff id.", example: "3f0c2b8e-6a7d-4f55-9a8e-1f2b3c4d5e6f", format: "uuid" })
  id: string;

  @ApiProperty({ description: "Lowercase sign-in name.", example: "test-editor-1" })
  username: string;

  @ApiProperty({ description: "Name shown in the admin.", example: "Test Editor" })
  displayName: string;

  @ApiProperty({ enum: StaffRole, enumName: "StaffRole", example: "editor" })
  role: StaffRole;

  @ApiProperty({ description: "False once an admin disabled the account.", example: true })
  active: boolean;

  @ApiProperty({ description: "Last sign-in, ISO 8601 UTC.", example: "2026-12-10T09:30:00.000Z", nullable: true, type: String })
  lastLoginAt: string | null;

  @ApiProperty({ description: "ISO 8601 UTC.", example: "2026-12-01T08:00:00.000Z" })
  createdAt: string;
}

export function toStaffAccount(staff: StaffUser): StaffAccountDto {
  return {
    id: staff.id,
    username: staff.username,
    displayName: staff.displayName,
    role: staff.role,
    active: staff.disabledAt === null,
    lastLoginAt: staff.lastLoginAt?.toISOString() ?? null,
    createdAt: staff.createdAt.toISOString(),
  };
}

/** Returned once when the admin left the password empty and the API generated one. */
export class GeneratedPasswordDto {
  @ApiProperty({
    description: "Shown once to the admin, who passes it on. Not stored in clear and cannot be shown again. Null when the admin chose the password.",
    example: "Kx7mPq2vRt9wZb4n",
    nullable: true,
    type: String,
  })
  generatedPassword: string | null;
}
