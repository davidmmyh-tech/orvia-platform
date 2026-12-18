import { applyDecorators, type CanActivate, createParamDecorator, type ExecutionContext, HttpStatus, Injectable, SetMetadata, UseGuards } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ApiForbiddenResponse, ApiNotFoundResponse, ApiParam } from "@nestjs/swagger";
import type { Request } from "express";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { PrismaService } from "@/infra/database/prisma.service";
import { accountPendingDeletion, accountSuspended, notFound, workspaceLocked } from "./errors";
import type { Membership } from "./membership";
import { isUuid } from "./uuid";
import type { AccountRole } from "@/generated/prisma/enums";

/**
 * The least role a route needs: `owner` (the account's one owner), `admin` (the owner or an
 * admin) or `member` (anyone in it). In a workspace: the owner and admins open every one, a member
 * those they were given (customer-accounts/README.md, Roles).
 */
export type Need = { scope: "account" | "workspace"; role: AccountRole };
const RANK: Record<AccountRole, number> = { owner: 3, admin: 2, member: 1 };

/** The owner and admins open every workspace and manage the account. */
export const manages = (role: AccountRole) => RANK[role] >= RANK.admin;
const ACCESS = "customer:access";
const DURING_DELETION = "customer:during-deletion";
const WHEN_SUSPENDED = "customer:when-suspended";
const WHEN_LOCKED = "customer:when-locked";
/** Requests that only read: open in a locked workspace. */
const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * The route stays open while its account is scheduled for deletion or suspended by staff: export,
 * the deletion routes and leave. People can always take their data out, delete it, or go.
 */
export const DuringDeletion = () => SetMetadata(DURING_DELETION, true);

/**
 * The route stays open while staff have suspended the account, but not while it is being deleted:
 * billing, so a payment problem can be fixed (subscriptions-and-payments.md, Rules and edge cases).
 */
export const WhenSuspended = () => SetMetadata(WHEN_SUSPENDED, true);

/**
 * The workspace route stays open while its workspace is locked (renewing-lines.md): only what
 * takes something away for good, deleting the workspace and disconnecting a channel's account.
 * Every other route that is not a read is refused there with `workspace_locked`.
 */
export const WhenLocked = () => SetMetadata(WHEN_LOCKED, true);


/**
 * Checks, from the database on every request, that the signed-in customer may use the account or
 * workspace in the path (customer-accounts/README.md, Workspace requests). Someone outside it
 * gets not_found, so ids cannot be probed; a member on an admin route gets forbidden.
 * Runs after CustomerAuthGuard (global guards run first).
 */
@Injectable()
export class AccountAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const need = this.reflector.get<Need | undefined>(ACCESS, context.getHandler());
    if (!need) throw new Error("AccountAccessGuard used without @AccountAccess or @WorkspaceAccess");
    const req = context.switchToHttp().getRequest<Request>();
    const userId = req.customer?.id;
    if (!userId) throw new Error("AccountAccessGuard needs a signed-in customer");

    let locked = false;
    if (need.scope === "account") req.membership = await this.account(userId, req.params.accountId);
    else ({ membership: req.membership, locked } = await this.workspace(userId, req.params.workspaceId));
    if (RANK[req.membership.role] < RANK[need.role]) {
      throw new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, `Needs the account's ${need.role} role`);
    }
    // Scheduled for deletion or suspended by staff: nobody works in it (deleting-accounts-and-users.md,
    // admin-views-bounces-and-recovery.md).
    if (!this.reflector.get<boolean | undefined>(DURING_DELETION, context.getHandler())) {
      const accountId = req.membership.accountId;
      const [pending, suspended] = await Promise.all([
        this.prisma.accountDeletion.count({ where: { accountId, status: "scheduled" } }),
        this.prisma.accountSuspension.count({ where: { accountId, liftedAt: null } }),
      ]);
      if (pending > 0) throw accountPendingDeletion();
      if (suspended > 0 && !this.reflector.get<boolean | undefined>(WHEN_SUSPENDED, context.getHandler())) throw accountSuspended();
    }
    // A locked workspace is read, not changed (renewing-lines.md). After the account's own states: they say more.
    if (locked && !READS.has(req.method) && !this.reflector.get<boolean | undefined>(WHEN_LOCKED, context.getHandler())) throw workspaceLocked();
    return true;
  }

  private async account(userId: string, accountId: unknown): Promise<Membership> {
    if (!isUuid(accountId)) throw notFound();
    const member = await this.prisma.accountMember.findUnique({ where: { accountId_userId: { accountId, userId } }, select: { id: true, role: true } });
    if (!member) throw notFound();
    return { memberId: member.id, accountId, role: member.role };
  }

  private async workspace(userId: string, workspaceId: unknown): Promise<{ membership: Membership; locked: boolean }> {
    if (!isUuid(workspaceId)) throw notFound();
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { accountId: true, lockedAt: true, account: { select: { members: { where: { userId }, select: { id: true, role: true, workspaces: { where: { workspaceId }, select: { workspaceId: true } } } } } } },
    });
    const member = workspace?.account.members[0];
    if (!workspace || !member || (!manages(member.role) && member.workspaces.length === 0)) throw notFound();
    return { membership: { memberId: member.id, accountId: workspace.accountId, role: member.role, workspaceId }, locked: workspace.lockedAt !== null };
  }
}

const forbiddenFor: Record<AccountRole, string> = {
  owner: "`forbidden` (not the owner), `account_pending_deletion`, `account_suspended` or `csrf_invalid`",
  admin: "`forbidden` (a member: not the owner or an admin), `account_pending_deletion`, `account_suspended` or `csrf_invalid`",
  member: "`account_pending_deletion`, `account_suspended` or `csrf_invalid`",
};
/** Added on workspace routes: a change in a locked workspace is refused unless the route is marked @WhenLocked. */
const LOCKED_NOTE = ". A change in a locked workspace: `workspace_locked` (reading still works)";

/** The route's `{accountId}` must be an account the caller belongs to, with at least `role`. */
export const AccountAccess = (role: AccountRole) =>
  applyDecorators(
    SetMetadata(ACCESS, { scope: "account", role } satisfies Need),
    ApiParam({ name: "accountId", format: "uuid", description: "An account the caller belongs to." }),
    UseGuards(AccountAccessGuard),
    ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such account, or the caller is not in it." }),
    ApiForbiddenResponse({ type: ErrorResponse, description: forbiddenFor[role] }),
  );

/** The route's `{workspaceId}` must be one the caller can open, with at least `role` in its account. */
export const WorkspaceAccess = (role: AccountRole) =>
  applyDecorators(
    SetMetadata(ACCESS, { scope: "workspace", role } satisfies Need),
    ApiParam({ name: "workspaceId", format: "uuid", description: "A workspace the caller can open." }),
    UseGuards(AccountAccessGuard),
    ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such workspace, or the caller cannot open it." }),
    ApiForbiddenResponse({ type: ErrorResponse, description: forbiddenFor[role] + LOCKED_NOTE }),
  );

/** The caller's membership, on routes with @AccountAccess or @WorkspaceAccess. */
export const CurrentMember = createParamDecorator((_data: unknown, context: ExecutionContext): Membership => {
  const membership = context.switchToHttp().getRequest<Request>().membership;
  if (!membership) throw new Error("CurrentMember used on a route without @AccountAccess or @WorkspaceAccess");
  return membership;
});
