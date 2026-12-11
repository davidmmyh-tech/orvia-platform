import type { CookieOptions, Response } from "express";
import type { AppConfig } from "../../../../config/app-config";
import { SESSION_MAX_MS } from "./session.store";

/**
 * The staff session. Must match addCookieAuth in bootstrap/configure-app.ts.
 * Customers get their own cookie; a guard reads only its own (plans/01, Staff and customer isolation).
 */
export const SESSION_COOKIE = "orvia_staff_session";

function options(config: AppConfig): CookieOptions {
  return {
    httpOnly: true,
    secure: !config.isLocal,
    sameSite: "lax",
    // No `domain`: the cookie stays on the API's own host and never reaches app.<domain> or admin.<domain>.
    path: "/",
  };
}

export function setSessionCookie(res: Response, token: string, config: AppConfig): void {
  // The server ends idle sessions sooner; this only bounds how long the browser keeps the cookie.
  res.cookie(SESSION_COOKIE, token, { ...options(config), maxAge: SESSION_MAX_MS });
}

export function clearSessionCookie(res: Response, config: AppConfig): void {
  res.clearCookie(SESSION_COOKIE, options(config));
}
