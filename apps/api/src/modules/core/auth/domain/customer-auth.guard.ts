import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { IS_PUBLIC } from "@/common/security/public";
import { isAdminPath, isStorefrontPath } from "@/common/security/route-groups";
import { PrismaService } from "@/infra/database/prisma.service";
import { CUSTOMER_SESSION_COOKIE } from "./session-cookie";
import { UserSessionStore } from "./user-session.store";

/**
 * Global guard: every route outside /v1/admin and /v1/storefront needs a signed-in customer unless it is @Public().
 * It reads only the customer cookie, so a staff session is unknown here. The user row is read on
 * each request, so a deleted user is signed out at once.
 */
@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: UserSessionStore,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;
    const req = context.switchToHttp().getRequest<Request>();
    // Staff routes and a store's visitors' routes have their own guards.
    if (isAdminPath(req.originalUrl) || isStorefrontPath(req.originalUrl)) return true;
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])) return true;

    const token = req.cookies?.[CUSTOMER_SESSION_COOKIE];
    const session = typeof token === "string" ? await this.sessions.touch(token) : null;
    const user = session
      ? await this.prisma.user.findUnique({ where: { id: session.ownerId }, select: { id: true, email: true, name: true, locale: true } })
      : null;
    if (!session || !user) throw new AppException(ErrorCode.unauthorized, HttpStatus.UNAUTHORIZED, "Sign in required");

    req.customer = { ...user, session: { id: session.id, confirmedAt: session.confirmedAt } };
    return true;
  }
}
