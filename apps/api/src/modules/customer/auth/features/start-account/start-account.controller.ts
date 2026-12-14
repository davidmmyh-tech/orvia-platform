import { Body, Controller, HttpStatus, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiProperty, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { IsISO31661Alpha2, IsString, MaxLength, MinLength } from "class-validator";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { AuditAction, AuditLog, AuditTarget, userActor } from "../../../../../infra/audit/audit.module";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { Trials } from "../../../entitlements/entitlements.module";
import { CustomerAuthEvent } from "../../domain/auth.events";
import type { AuthenticatedUser } from "../../domain/authenticated-user";
import { CurrentUser } from "../../domain/decorators";
import { SignupCompleter } from "../../domain/signup-completer";
import { SignupGate } from "../../domain/signup-gate";

export class StartAccountDto {
  @ApiProperty({ description: "The business name: the account's first workspace.", example: "Test Business 1", minLength: 1, maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  businessName: string;

  @ApiProperty({ description: "Billing country, ISO 3166-1 alpha-2. Fixed afterwards; EG pays in EGP, others in USD.", example: "EG" })
  @IsISO31661Alpha2()
  country: string;
}

export class StartedAccountDto {
  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d" })
  accountId: string;

  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d", description: "The account's first workspace." })
  workspaceId: string;
}

const alreadyOwner = () => new AppException(ErrorCode.account_already_owned, HttpStatus.CONFLICT, "The user already owns an account");

/**
 * A signed-in user who owns no account starts their own (members-and-workspaces.md): someone who
 * joined by invite, left or was removed has no other way to one, since sign-up refuses their email.
 * The same as completing a sign-up: the account, its first workspace, the owner, and the trial.
 */
@ApiTags("users")
@ApiCookieAuth("orvia_customer_session")
@Controller("me/account")
export class StartAccountController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gate: SignupGate,
    private readonly completer: SignupCompleter,
    private readonly trials: Trials,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StartAccountController.name);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @ApiOperation({
    operationId: "users_startAccount",
    summary: "Start your own account",
    description: "Only for a user who owns no account; a user owns at most one. Creates the account with its first workspace and makes the caller its owner. The trial is decided as at sign-up.",
  })
  @ApiDataResponse(StartedAccountDto, { status: 201, description: "The new account and its first workspace." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`signup_closed` (flag `customer_signup` off) or `csrf_invalid`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`account_already_owned`" })
  async start(@CurrentUser() user: AuthenticatedUser, @Body() body: StartAccountDto): Promise<StartedAccountDto> {
    await this.gate.assertOpen();
    const businessName = body.businessName.trim();
    if (!businessName) {
      throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "businessName", rule: "isNotEmpty" }]);
    }
    if ((await this.prisma.accountMember.count({ where: { userId: user.id, role: "owner" } })) > 0) throw alreadyOwner();

    let opened;
    try {
      opened = await this.prisma.$transaction(async (tx) => {
        const created = await this.completer.openAccount(tx, user.id, { businessName, billingCountry: body.country.toUpperCase(), activate: true });
        await this.audit.record(
          { actor: userActor(user.id), action: AuditAction.accountStarted, target: { type: AuditTarget.account, id: created.accountId }, after: { workspaceId: created.workspaceId } },
          tx,
        );
        return created;
      });
    } catch (error) {
      // Two requests at once: the database lets one user own one account.
      if ((error as { code?: string }).code === "P2002") throw alreadyOwner();
      throw error;
    }
    if (opened.trialStarted) await this.trials.announce(opened.accountId);
    this.logger.info({ event: CustomerAuthEvent.accountStarted, userId: user.id, accountId: opened.accountId }, "Account started by an existing user");
    return { accountId: opened.accountId, workspaceId: opened.workspaceId };
  }
}
