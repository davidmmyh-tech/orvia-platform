import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException, RetryLaterException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../../../../../common/security/password";
import type { Locale } from "../../../../../generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, userActor } from "../../../../../infra/audit/audit.module";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { hashToken, invalidCredentials, looksLikeToken, PasswordHasher, SignInLimiter, tokenInvalid, UserSessionStore } from "../../../auth/auth.module";
import { AccountsEvent } from "../../domain/accounts.events";
import type { InvitePreviewDto } from "./accept-invite.dto";
import { accountPendingDeletion, accountSuspended } from "../../domain/errors";

export type AcceptInput = { token: string; name?: string; password?: string; locale?: Locale };
/** `sessionToken`: a new session to set as the cookie, unless the request was already signed in as them. */
export type Accepted = { workspaceId: string; sessionToken: string | null };

const missing = (field: string, rule: string) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field, rule }]);

/**
 * Joining from an invite link (members-and-workspaces.md). Accepting proves the inbox, so a new
 * user created here is verified. The invite is single use: deleted in the same transaction.
 */
@Injectable()
export class AcceptInviteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly sessions: UserSessionStore,
    private readonly limiter: SignInLimiter,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AcceptInviteService.name);
  }

  async preview(token: string): Promise<InvitePreviewDto> {
    const invite = await this.find(token);
    const user = await this.prisma.user.findUnique({ where: { email: invite.email }, select: { id: true } });
    return {
      email: invite.email,
      invitedByName: invite.invitedBy?.user.name ?? null,
      hasUser: user !== null,
      workspaces: invite.workspaces.map(({ workspace: { id, name } }) => ({ id, name })),
    };
  }

  /** `signedInUserId`: who the request's session belongs to, if any. */
  async accept(input: AcceptInput, signedInUserId: string | null, ip: string): Promise<Accepted> {
    const invite = await this.find(input.token);
    const existing = await this.prisma.user.findUnique({ where: { email: invite.email }, select: { id: true, passwordHash: true } });

    // Never join the wrong person: a session for anyone else is refused before any password check.
    if (signedInUserId && signedInUserId !== existing?.id) {
      throw new AppException(ErrorCode.invite_for_other_user, HttpStatus.FORBIDDEN, "Signed in as someone else");
    }
    const userId = existing ? await this.checkExisting(existing, invite.email, input.password, signedInUserId, ip) : null;
    const newUser = existing ? null : await this.newUserData(input);

    const now = this.clock.now();
    const joined = await this.prisma.$transaction(async (tx) => {
      // Single use: whoever deletes the row first joins.
      const { count } = await tx.invite.deleteMany({ where: { id: invite.id } });
      if (count === 0) throw tokenInvalid();
      const id =
        userId ??
        (await tx.user.create({ data: { email: invite.email, ...newUser!, createdAt: now, lastLoginAt: now }, select: { id: true } })).id;
      // Their pending sign-ups for this email can never complete now.
      await tx.pendingSignup.deleteMany({ where: { email: invite.email } });
      const already = await tx.accountMember.findUnique({ where: { accountId_userId: { accountId: invite.accountId, userId: id } }, select: { id: true } });
      if (already) return { userId: id, memberId: already.id };
      const member = await tx.accountMember.create({ data: { accountId: invite.accountId, userId: id, role: "member", createdAt: now }, select: { id: true } });
      await tx.workspaceAccess.createMany({ data: invite.workspaces.map((w) => ({ memberId: member.id, workspaceId: w.workspace.id })) });
      await this.audit.record(
        { actor: userActor(id), action: AuditAction.memberJoined, target: { type: AuditTarget.member, id: member.id }, after: { accountId: invite.accountId, inviteId: invite.id } },
        tx,
      );
      return { userId: id, memberId: member.id };
    });

    const sessionToken = signedInUserId ? null : await this.sessions.create(joined.userId);
    this.logger.info({ event: AccountsEvent.inviteAccepted, accountId: invite.accountId, inviteId: invite.id, memberId: joined.memberId, newUser: !existing }, "Invite accepted");
    return { workspaceId: invite.workspaces[0]!.workspace.id, sessionToken };
  }

  /** An existing user joins with their password, counted like a sign-in, or as the signed-in user. */
  private async checkExisting(user: { id: string; passwordHash: string }, email: string, password: string | undefined, signedInUserId: string | null, ip: string): Promise<string> {
    if (signedInUserId === user.id) return user.id;
    if (!password) throw missing("password", "isNotEmpty");
    const wait = await this.limiter.check(email, ip);
    if (wait) throw new RetryLaterException(ErrorCode.sign_in_delayed, Math.ceil(wait.waitMs / 1000), "Too many failed sign-ins; wait before trying again");
    if (!(await this.passwords.verify(user.passwordHash, password))) {
      await this.limiter.fail(email, ip);
      this.logger.warn({ event: AccountsEvent.inviteAcceptFailed, reason: "wrong_password", userId: user.id }, "Invite accept refused");
      throw invalidCredentials();
    }
    await this.limiter.clear(email, ip);
    return user.id;
  }

  private async newUserData(input: AcceptInput) {
    if (!input.name?.trim()) throw missing("name", "isNotEmpty");
    if (!input.password) throw missing("password", "isNotEmpty");
    if (input.password.length < MIN_PASSWORD_LENGTH) throw missing("password", "minLength");
    if (input.password.length > MAX_PASSWORD_LENGTH) throw missing("password", "maxLength");
    if (!input.locale) throw missing("locale", "isIn");
    return { name: input.name.trim(), passwordHash: await this.passwords.hash(input.password), locale: input.locale };
  }

  private async find(token: string) {
    if (!looksLikeToken(token)) throw tokenInvalid();
    const invite = await this.prisma.invite.findUnique({
      where: { tokenHash: hashToken(token) },
      select: {
        id: true,
        accountId: true,
        email: true,
        expiresAt: true,
        invitedBy: { select: { user: { select: { name: true } } } },
        workspaces: { orderBy: { workspace: { createdAt: "asc" } }, select: { workspace: { select: { id: true, name: true } } } },
      },
    });
    if (!invite || invite.expiresAt <= this.clock.now() || invite.workspaces.length === 0) throw tokenInvalid();
    // Nobody joins an account that is being deleted; the invite works again if the deletion is canceled.
    if ((await this.prisma.accountDeletion.count({ where: { accountId: invite.accountId, status: "scheduled" } })) > 0) throw accountPendingDeletion();
    // Nor one staff suspended; the invite works again once it is lifted.
    if ((await this.prisma.accountSuspension.count({ where: { accountId: invite.accountId, liftedAt: null } })) > 0) throw accountSuspended();
    return invite;
  }
}
