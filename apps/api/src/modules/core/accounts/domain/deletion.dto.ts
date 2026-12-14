import { ApiProperty } from "@nestjs/swagger";

/** An account, named by its workspaces: accounts have no name of their own. */
export class DeletionAccountDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ type: [String], description: "Its workspace names, oldest first.", example: ["Test Business 1"] })
  workspaces: string[];
}

/** What deleting an account deletes: the dialog shows it before the password, and the deletion page after. */
export class AccountDeletionDto extends DeletionAccountDto {
  @ApiProperty({ type: String, format: "date-time", description: "When the account is deleted: the scheduled date, else what asking now gives (14 days)." })
  dueAt: Date;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Set while a deletion is scheduled." })
  scheduledFor: Date | null;

  @ApiProperty({ description: "People other than the owner (admins and members) who lose access.", example: 2 })
  memberCount: number;

  @ApiProperty({ description: "The owner's user goes with the account: they are in no other account, or asked through `me_delete`." })
  userGoes: boolean;

  @ApiProperty({ type: [DeletionAccountDto], description: "Other accounts they are in, as an admin or a member, which keep their user. Empty when it goes." })
  staysIn: DeletionAccountDto[];
}

export class ScheduledDeletionDto {
  @ApiProperty({ type: String, format: "date-time" })
  dueAt: Date;
}

export class ManagedAccountDeletionDto extends DeletionAccountDto {
  @ApiProperty({ example: 2 })
  memberCount: number;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  scheduledFor: Date | null;
}

/** What "Delete my user" deletes. */
export class UserDeletionDto {
  @ApiProperty({ description: "True for someone who owns no account: their user is deleted at once." })
  immediate: boolean;

  @ApiProperty({ type: String, format: "date-time", description: "When the account they own is deleted, if they ask now." })
  dueAt: Date;

  @ApiProperty({ type: ManagedAccountDeletionDto, nullable: true, description: "The account they own: deleted after 14 days, and their user with it. Null when they own none." })
  account: ManagedAccountDeletionDto | null;

  @ApiProperty({ type: [DeletionAccountDto], description: "Other accounts they are in, as an admin or a member, left when their user goes." })
  leaves: DeletionAccountDto[];
}

export class UserDeletionResultDto {
  @ApiProperty({ enum: ["deleted", "scheduled"], description: "`deleted`: the user is gone and signed out. `scheduled`: the account they own is scheduled, and their user goes with it." })
  result: "deleted" | "scheduled";
}
