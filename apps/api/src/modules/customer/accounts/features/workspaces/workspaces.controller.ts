import { Body, Controller, Delete, HttpCode, HttpStatus, Patch, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { PinoLogger } from "nestjs-pino";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { AuditAction, AuditLog, AuditTarget, userActor } from "../../../../../infra/audit/audit.module";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { assertRecentPassword, type AuthenticatedUser, CurrentUser, MeWorkspaceDto } from "../../../auth/auth.module";
import { Entitlements } from "../../../entitlements/entitlements.module";
import { Notifications } from "../../../notifications/notifications.module";
import { AccountAccess, CurrentMember, WorkspaceAccess } from "../../domain/account-access.guard";
import { AccountsEvent } from "../../domain/accounts.events";
import { lastWorkspace } from "../../domain/errors";
import { WorkspaceNameField } from "../../domain/fields";
import type { Membership } from "../../domain/membership";

export class WorkspaceNameDto {
  @WorkspaceNameField()
  name: string;
}

/** Names are customer content: the audit event and logs keep ids only. */
@ApiTags("workspaces")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`name`: 1 to 80 characters, not only spaces)" })
@Controller()
export class WorkspacesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly entitlements: Entitlements,
    private readonly notifications: Notifications,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(WorkspacesController.name);
  }

  @Post("accounts/:accountId/workspaces")
  @AccountAccess("admin")
  @ApiOperation({ operationId: "workspaces_create", summary: "Add a workspace", description: "The owner and admins open it at once; members only when given access." })
  @ApiDataResponse(MeWorkspaceDto, { status: HttpStatus.CREATED, description: "Created." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`limit_reached` (details: `workspaces` and `max`; flag plan_limits on), `plan_required` (no subscription or running trial; flag plan_limits on), `forbidden` (a member) or `csrf_invalid`" })
  async create(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: WorkspaceNameDto): Promise<MeWorkspaceDto> {
    const workspace = await this.prisma.$transaction(async (tx) => {
      await this.entitlements.check(tx, caller.accountId, "workspaces");
      const created = await tx.workspace.create({ data: { accountId: caller.accountId, name: body.name.trim(), createdAt: this.clock.now() }, select: { id: true, accountId: true, name: true } });
      await this.audit.record({ actor: userActor(user.id), action: AuditAction.workspaceCreated, target: { type: AuditTarget.workspace, id: created.id }, after: { accountId: caller.accountId } }, tx);
      return created;
    });
    this.logger.info({ event: AccountsEvent.workspaceCreated, accountId: caller.accountId, workspaceId: workspace.id }, "Workspace created");
    return workspace;
  }

  @Patch("workspaces/:workspaceId")
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "workspaces_rename", summary: "Rename a workspace", description: "The owner or an admin of the workspace's account." })
  @ApiDataResponse(MeWorkspaceDto, { description: "Renamed." })
  async rename(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: WorkspaceNameDto): Promise<MeWorkspaceDto> {
    const workspaceId = this.workspaceIdOf(caller);
    const workspace = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.workspace.update({ where: { id: workspaceId }, data: { name: body.name.trim() }, select: { id: true, accountId: true, name: true } });
      await this.audit.record({ actor: userActor(user.id), action: AuditAction.workspaceRenamed, target: { type: AuditTarget.workspace, id: saved.id } }, tx);
      return saved;
    });
    this.logger.info({ event: AccountsEvent.workspaceRenamed, accountId: caller.accountId, workspaceId }, "Workspace renamed");
    return workspace;
  }

  /**
   * Deletes the workspace and everything in it, at once. The account row is locked first, so two
   * deletes at the same time cannot remove the last two workspaces. Invites that gave only this
   * workspace go too: they would let someone join with nothing to open.
   */
  @Delete("workspaces/:workspaceId")
  @HttpCode(204)
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "workspaces_delete",
    summary: "Delete a workspace and its work",
    description: "The owner or an admin, with the password typed in the last 10 minutes (`auth_confirmPassword`). Members who could open it are emailed. The last workspace cannot be deleted: delete the account instead.",
  })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`reauth_required`, `forbidden` (a member) or `csrf_invalid`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`last_workspace`" })
  async delete(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<void> {
    assertRecentPassword(user, this.clock.now());
    const workspaceId = this.workspaceIdOf(caller);

    const { name, members, invites } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM accounts WHERE id = ${caller.accountId}::uuid FOR UPDATE`;
      if ((await tx.workspace.count({ where: { accountId: caller.accountId } })) <= 1) throw lastWorkspace();

      const workspace = await tx.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { name: true } });
      const access = await tx.workspaceAccess.findMany({ where: { workspaceId }, select: { member: { select: { id: true, user: { select: { name: true, email: true, locale: true } } } } } });
      const onlyThis = await tx.invite.findMany({ where: { accountId: caller.accountId, workspaces: { every: { workspaceId } } }, select: { id: true } });
      await tx.invite.deleteMany({ where: { id: { in: onlyThis.map((i) => i.id) } } });
      // Access rows and invite links to it go with it (ON DELETE CASCADE).
      await tx.workspace.delete({ where: { id: workspaceId } });
      await this.audit.record(
        { actor: userActor(user.id), action: AuditAction.workspaceDeleted, target: { type: AuditTarget.workspace, id: workspaceId }, before: { accountId: caller.accountId, invitesRemoved: onlyThis.length } },
        tx,
      );
      return { name: workspace.name, members: access.map((a) => ({ memberId: a.member.id, ...a.member.user })), invites: onlyThis.length };
    });

    // Job ids are logged: the key holds ids, never the address.
    for (const member of members) {
      await this.notifications.send({ template: "workspace_deleted", to: member.email, locale: member.locale, params: { name: member.name, workspace: name } }, `workspace-deleted-${workspaceId}-${member.memberId}`);
    }
    this.logger.info({ event: AccountsEvent.workspaceDeleted, accountId: caller.accountId, workspaceId, membersNotified: members.length, invitesRemoved: invites }, "Workspace deleted");
  }

  private workspaceIdOf(caller: Membership): string {
    if (!caller.workspaceId) throw new Error("needs @WorkspaceAccess");
    return caller.workspaceId;
  }
}
