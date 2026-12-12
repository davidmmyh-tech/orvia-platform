import { Controller, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { PinoLogger } from "nestjs-pino";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../../infra/audit/audit.module";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { DailyCounters } from "../../../../../infra/metrics/daily-counters";
import { SignupCompleter } from "../../../../customer/auth/auth.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { UsersEvent } from "../../domain/users.events";
import { VerifiedSignupDto } from "../../domain/pending-signup.dto";

@ApiTags("users", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("pending-signups")
export class VerifyPendingSignupController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly completer: SignupCompleter,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(VerifyPendingSignupController.name);
  }

  @Post(":pendingSignupId/verify")
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "pendingSignups_verify",
    summary: "Verify a sign-up by hand",
    description:
      "Staff admins, after confirming another way that the person owns the address. Creates the user, account and workspace as if the link were opened, without signing anyone in; the trial starts at their first sign-in. Recorded as `user.email_verified_by_staff`.",
  })
  @ApiDataResponse(VerifiedSignupDto, { status: HttpStatus.CREATED, description: "The user now exists and can sign in with the password they chose." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: already verified, expired or removed." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  async verify(@Param("pendingSignupId", new ParseUUIDPipe()) pendingSignupId: string, @CurrentStaff() actor: AuthenticatedStaff): Promise<VerifiedSignupDto> {
    const now = this.clock.now();
    const created = await this.prisma.$transaction(async (tx) => {
      const pending = await tx.pendingSignup.findUnique({ where: { id: pendingSignupId } });
      if (!pending || pending.expiresAt <= now) return null;
      const done = await this.completer.complete(tx, pending, { activate: false });
      if (!done) return null;
      await this.audit.record(
        {
          actor: staffActor(actor.id),
          action: AuditAction.userEmailVerifiedByStaff,
          target: { type: AuditTarget.user, id: done.userId },
          after: { pendingSignupId, accountId: done.accountId, workspaceId: done.workspaceId },
        },
        tx,
      );
      return done;
    });
    if (!created) throw new NotFoundException("Pending sign-up not found");

    this.logger.info({ event: UsersEvent.pendingSignupVerified, actorId: actor.id, pendingSignupId, userId: created.userId }, "Sign-up verified by staff");
    await this.counters.add("signups_verified");
    return created;
  }
}
