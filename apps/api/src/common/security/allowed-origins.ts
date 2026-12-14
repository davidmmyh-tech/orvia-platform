import { HttpStatus } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";

/**
 * Refuses browser requests from an origin outside `allowed` (an empty list allows any, for
 * local use) on the paths `applies` picks. CORS alone only stops a page reading the answer;
 * this stops the request itself, so the dashboard can never call a staff route and the admin
 * never a customer route (customer-accounts/README.md, Staff and customer isolation).
 * Requests without an Origin header (servers, scripts, tests) are left to the session guards.
 */
export function allowedOriginsMiddleware(applies: (url: string) => boolean, allowed: readonly string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!applies(req.originalUrl)) return next();
    const origin = req.get("origin");
    if (allowed.length === 0 || !origin || allowed.includes(origin)) return next();
    next(new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "Origin not allowed for this route"));
  };
}
