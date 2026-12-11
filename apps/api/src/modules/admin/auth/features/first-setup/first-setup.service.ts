import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { AppConfig } from "../../../../../config/app-config";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../../infra/audit/audit.module";
import { AuthEvent, type SetupRefusalReason } from "../../domain/auth.events";
import { PasswordHasher } from "../../../../../common/security/password";
import { SessionStore } from "../../domain/session.store";
import type { StaffProfileDto } from "../../domain/staff-profile.dto";
import { type FirstSetupDto, SetupStatus, type SetupStatusDto } from "./first-setup.dto";
import { checkSetupAccess } from "./setup-token";

/** Serializes setups across API instances (any constant unique to this lock). */
const SETUP_LOCK_KEY = 7_202_612_110;

const refusal: Record<SetupRefusalReason, { code: ErrorCode; status: HttpStatus; message: string }> = {
  done: { code: ErrorCode.setup_done, status: HttpStatus.CONFLICT, message: "Setup is already done" },
  closed: { code: ErrorCode.setup_closed, status: HttpStatus.FORBIDDEN, message: "Setup is closed: no SETUP_TOKEN configured" },
  token_invalid: { code: ErrorCode.setup_token_invalid, status: HttpStatus.FORBIDDEN, message: "Invalid setup token" },
};

/** Creates the first admin on an empty install (docs/features/first-time-setup.md). */
@Injectable()
export class FirstSetupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly sessions: SessionStore,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(FirstSetupService.name);
  }

  async status(): Promise<SetupStatusDto> {
    const tokenRequired = !this.config.isLocal;
    if ((await this.prisma.staffUser.count()) > 0) return { status: SetupStatus.done, tokenRequired };
    const configured = this.config.isLocal || Boolean(this.config.get("SETUP_TOKEN"));
    return { status: configured ? SetupStatus.open : SetupStatus.closed, tokenRequired };
  }

  /** Creates the first admin and returns their profile and a new session token. */
  async setup(input: FirstSetupDto): Promise<{ profile: StaffProfileDto; token: string }> {
    const access = checkSetupAccess({
      isLocal: this.config.isLocal,
      configured: this.config.get("SETUP_TOKEN"),
      given: input.setupToken,
    });
    if (access !== "allowed") this.refuse(access);

    // Hash before taking the lock: argon2 is slow, the lock should be short.
    const passwordHash = await this.passwords.hash(input.password);
    const staff = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SETUP_LOCK_KEY}::bigint)`;
      if ((await tx.staffUser.count()) > 0) return null;
      const created = await tx.staffUser.create({
        data: {
          username: input.username,
          displayName: input.displayName,
          role: "admin",
          passwordHash,
          lastLoginAt: this.clock.now(),
        },
        select: { id: true, username: true, displayName: true, role: true },
      });
      // Nobody is signed in yet, so the system is the actor.
      await this.audit.record(
        { actor: staffActor(null), action: AuditAction.staffCreated, target: { type: AuditTarget.staff, id: created.id }, after: { role: created.role } },
        tx,
      );
      return created;
    });
    if (!staff) this.refuse("done");

    const token = await this.sessions.create(staff.id);
    this.logger.info({ event: AuthEvent.setupCompleted, staffId: staff.id }, "First-time setup completed");
    return { profile: staff, token };
  }

  private refuse(reason: SetupRefusalReason): never {
    this.logger.warn({ event: AuthEvent.setupRefused, reason }, "First-time setup refused");
    const { code, status, message } = refusal[reason];
    throw new AppException(code, status, message);
  }
}
