import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import { IS_PUBLIC } from "../../../../common/security/public";
import { isAdminPath } from "../../../../common/security/route-groups";
import type { StaffRole } from "../../../../generated/prisma/enums";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { STAFF_ROLES } from "./decorators";
import { SESSION_COOKIE } from "./session-cookie";
import { SessionStore } from "./session.store";

/**
 * Global guard: every route under /v1/admin needs a signed-in staff member unless it is @Public().
 * The staff row is read on each request, so a role change or a disabled account
 * takes effect at once. Every other route belongs to CustomerAuthGuard.
 */
@Injectable()
export class StaffAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionStore,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;
    const targets = [context.getHandler(), context.getClass()];
    const req = context.switchToHttp().getRequest<Request>();
    // Customer routes have their own guard (modules/customer/auth).
    if (!isAdminPath(req.originalUrl)) return true;
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const token = req.cookies?.[SESSION_COOKIE];
    const staffId = typeof token === "string" ? ((await this.sessions.touch(token))?.ownerId ?? null) : null;
    const staff = staffId
      ? await this.prisma.staffUser.findUnique({
          where: { id: staffId },
          select: { id: true, username: true, displayName: true, role: true, disabledAt: true },
        })
      : null;

    if (!staff || staff.disabledAt) {
      if (staff?.disabledAt) await this.sessions.revokeAll(staff.id);
      throw new AppException(ErrorCode.unauthorized, HttpStatus.UNAUTHORIZED, "Sign in required");
    }

    const roles = this.reflector.getAllAndOverride<StaffRole[] | undefined>(STAFF_ROLES, targets);
    if (roles?.length && !roles.includes(staff.role)) {
      throw new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "Role not allowed");
    }

    req.staff = { id: staff.id, username: staff.username, displayName: staff.displayName, role: staff.role };
    return true;
  }
}
