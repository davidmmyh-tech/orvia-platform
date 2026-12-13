import { Module } from "@nestjs/common";
import { FlagsModule } from "../../admin/flags/flags.module";
import { CustomerAuthModule } from "../auth/auth.module";
import { EntitlementsModule } from "../entitlements/entitlements.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { AccountAccessGuard } from "./domain/account-access.guard";
import { AccountDeletions } from "./domain/account-deletions";
import { AccountLifecycle } from "./domain/account-lifecycle";
import { AccountDeletionController } from "./features/account-deletion/account-deletion.controller";
import { DeleteMeController } from "./features/delete-me/delete-me.controller";
import { AccountExport } from "./features/export/account-export";
import { ExportController } from "./features/export/export.controller";
import { AcceptInviteController } from "./features/accept-invite/accept-invite.controller";
import { AcceptInviteService } from "./features/accept-invite/accept-invite.service";
import { InvitesController } from "./features/invites/invites.controller";
import { InvitesService } from "./features/invites/invites.service";
import { MembersController } from "./features/members/members.controller";
import { MembersService } from "./features/members/members.service";
import { WorkspacesController } from "./features/workspaces/workspaces.controller";

/** Public surface for other modules (they import only this file). */
export { AccountAccess, CurrentMember, DuringDeletion, WhenSuspended, WorkspaceAccess } from "./domain/account-access.guard";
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
@Module({
  imports: [CustomerAuthModule, FlagsModule, NotificationsModule, EntitlementsModule],
  controllers: [MembersController, InvitesController, AcceptInviteController, WorkspacesController, AccountDeletionController, ExportController, DeleteMeController],
  providers: [AccountAccessGuard, MembersService, InvitesService, AcceptInviteService, AccountDeletions, AccountExport, AccountLifecycle],
  exports: [AccountAccessGuard, AccountLifecycle],
})
export class AccountsModule {}
