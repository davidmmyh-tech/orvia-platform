import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { PrismaService } from "@/infra/database/prisma.service";
import { CustomerAuthEvent, SignupCompleter, SignupGate } from "@/modules/core/auth/auth.module";
import { Trials } from "@/modules/core/entitlements/entitlements.module";

const alreadyOwner = () => new AppException(ErrorCode.account_already_owned, HttpStatus.CONFLICT, "The user already owns an account");

/**
 * A signed-in user who owns no account starts their own (members-and-workspaces.md). The same as
 * completing a sign-up: the account, its first workspace, the owner, and the trial.
 */
@Injectable()
export class StartAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gate: SignupGate,
    private readonly completer: SignupCompleter,
    private readonly trials: Trials,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StartAccountService.name);
  }

  /** `country` is the request's CF-IPCountry header: checked by the gate, never kept. */
  async start(userId: string, input: { businessName: string }, country: string | undefined): Promise<{ accountId: string; workspaceId: string }> {
    await this.gate.assertOpenFrom(country);
    const businessName = input.businessName.trim();
    if (!businessName) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "businessName", rule: "isNotEmpty" }]);
    if ((await this.prisma.accountMember.count({ where: { userId, role: "owner" } })) > 0) throw alreadyOwner();

    let opened;
    try {
      opened = await this.prisma.$transaction(async (tx) => {
        const created = await this.completer.openAccount(tx, userId, { businessName, activate: true });
        await this.audit.record({ actor: userActor(userId), action: AuditAction.accountStarted, target: { type: AuditTarget.account, id: created.accountId }, after: { workspaceId: created.workspaceId } }, tx);
        return created;
      });
    } catch (error) {
      // Two requests at once: the database lets one user own one account.
      if ((error as { code?: string }).code === "P2002") throw alreadyOwner();
      throw error;
    }
    if (opened.trialStarted) await this.trials.announce(opened.accountId);
    this.logger.info({ event: CustomerAuthEvent.accountStarted, userId, accountId: opened.accountId }, "Account started by an existing user");
    return { accountId: opened.accountId, workspaceId: opened.workspaceId };
  }
}
