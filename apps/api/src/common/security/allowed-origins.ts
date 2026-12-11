import { HttpStatus } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { AppException } from "../errors/app-exception";
import { ErrorCode } from "../errors/error-codes";

/**
 * Refuses browser requests from an origin outside `allowed` (an empty list allows any, for
 * local use). CORS alone only stops a page reading the answer; this stops the request itself,
 * so the dashboard can never call a staff route (plans/01, Staff and customer isolation).
 * Requests without an Origin header (servers, scripts, tests) are left to the session guard.
 */
export function allowedOriginsMiddleware(pathPrefix: string, allowed: readonly string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.originalUrl.startsWith(pathPrefix)) return next();
    const origin = req.get("origin");
    if (allowed.length === 0 || !origin || allowed.includes(origin)) return next();
    next(new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "Origin not allowed for this route"));
  };
}
