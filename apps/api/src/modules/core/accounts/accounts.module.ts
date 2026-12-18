/**
 * Accounts, their members and their workspaces
 * (docs/features/customer-accounts/members-and-workspaces.md): who is in an account with which role,
 * the guards that check it on every account and workspace route, and deleting an account.
 */
import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { AccountAccessGuard } from "./domain/account-access.guard";
import { AccountDeletions } from "./domain/account-deletions";
import { AccountLifecycle } from "./domain/account-lifecycle";

/** Public surface for other modules (they import only this file). */
export { AccountAccess, CurrentMember, DuringDeletion, WhenLocked, WhenSuspended, WorkspaceAccess } from "./domain/account-access.guard";
export { assertWorkspaceInUse, IN_USE_WORKSPACE } from "./domain/workspace-locks";
export { AccountLifecycle } from "./domain/account-lifecycle";
export type { Membership } from "./domain/membership";
export { AccountDeletions } from "./domain/account-deletions";
export { accountPendingDeletion } from "./domain/errors";
export { accountsRules } from "./retention";

/**
 * Members and roles, invites, workspace access and workspaces
 * (docs/features/customer-accounts/members-and-workspaces.md), and deleting accounts and users
 * (deleting-accounts-and-users.md). Later features put their
 * workspace routes behind @WorkspaceAccess from here.
 */
// For this module's features in the caller groups.
export { AccountDeletionDto, ScheduledDeletionDto, UserDeletionDto, UserDeletionResultDto } from "./domain/deletion.dto";
export { AccountsEvent } from "./domain/accounts.events";
export { WorkspaceIdsField, WorkspaceNameField } from "./domain/fields";
export { WorkspaceRefDto } from "./domain/workspace-ref.dto";
export { accountSuspended, forbidden, lastWorkspace, notFound, ownerCannotLeave, unknownWorkspaces, workspaceLocked } from "./domain/errors";
export { isUuid } from "./domain/uuid";
export { joinNames } from "./domain/workspace-names";
export { manages } from "./domain/account-access.guard";

@Module({
  imports: [CustomerAuthModule, FlagsModule, NotificationsModule, EntitlementsModule],
  providers: [AccountAccessGuard, AccountDeletions, AccountLifecycle],
  exports: [AccountAccessGuard, AccountDeletions, AccountLifecycle],
})
export class AccountsModule {}
