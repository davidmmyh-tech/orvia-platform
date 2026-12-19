import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { isStorefrontPath } from "./route-groups";

/**
 * CSRF protection for cookie auth: double-submit token (SETUP.md step 0.8).
 * The API sets a readable cookie; the apps send its value back in a header on every
 * state-changing request (@orvistra/api-client does this). A cross-site page cannot read
 * the cookie, so it cannot forge the header.
 */
export const CSRF_COOKIE = "orvistra_csrf";
export const CSRF_HEADER = "x-csrf-token";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const SKIP_CSRF = "orvistra:skip-csrf";

/** For endpoints called by other servers without cookies, such as payment webhooks. They must verify a signature instead. */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF, true);

export function csrfCookieMiddleware(options: { secure: boolean; domain?: string }) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.cookies?.[CSRF_COOKIE]) {
      res.cookie(CSRF_COOKIE, randomBytes(32).toString("base64url"), {
        httpOnly: false,
        secure: options.secure,
        sameSite: "lax",
        domain: options.domain,
        path: "/",
      });
    }
    next();
  };
}

function sameToken(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== "http") return true;
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;
    // No browser calls these: the sites app does, with the internal key, after checking the
    // shopper's request came from the store's own origin.
    if (isStorefrontPath(req.originalUrl)) return true;
    if (this.reflector.getAllAndOverride<boolean>(SKIP_CSRF, [context.getHandler(), context.getClass()])) return true;

    const cookie = req.cookies?.[CSRF_COOKIE];
    const header = req.get(CSRF_HEADER);
    if (typeof cookie === "string" && header && sameToken(cookie, header)) return true;
    throw new AppException(ErrorCode.csrf_invalid, HttpStatus.FORBIDDEN, "Missing or invalid CSRF token");
  }
}
