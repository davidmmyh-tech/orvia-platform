import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { AcceptInviteController } from "./features/accept-invite/accept-invite.controller";
import { AcceptInviteService } from "./features/accept-invite/accept-invite.service";
import { AccountDeletionController } from "./features/account-deletion/account-deletion.controller";
import { DeleteMeController } from "./features/delete-me/delete-me.controller";
import { ExportsModule } from "@/modules/core/exports/exports.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { ExportController } from "./features/export/export.controller";
import { InvitesController } from "./features/invites/invites.controller";
import { InvitesService } from "./features/invites/invites.service";
import { MembersController } from "./features/members/members.controller";
import { MembersService } from "./features/members/members.service";
import { WorkspacesController } from "./features/workspaces/workspaces.controller";
import { WorkspacesService } from "./features/workspaces/workspaces.service";

/** Dashboard routes for members, invites, workspaces and account deletion. */
@Module({
  imports: [AccountsModule, CustomerAuthModule, FlagsModule, NotificationsModule, EntitlementsModule, ExportsModule, SitesModule],
  controllers: [MembersController, InvitesController, AcceptInviteController, WorkspacesController, AccountDeletionController, ExportController, DeleteMeController],
  providers: [MembersService, InvitesService, AcceptInviteService, WorkspacesService],
})
export class CustomerAccountsModule {}
