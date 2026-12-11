import type { CookieOptions, Response } from "express";
import type { AppConfig } from "../../../../config/app-config";
import { SESSION_MAX_MS } from "../../../../infra/sessions/redis-session-store";

/** The customer session. The staff guard never reads it, nor this guard the staff cookie. */
export const CUSTOMER_SESSION_COOKIE = "orvia_customer_session";

function options(config: AppConfig): CookieOptions {
  // No `domain`: the cookie stays on the API's own host.
  return { httpOnly: true, secure: !config.isLocal, sameSite: "lax", path: "/" };
}

export function setCustomerSessionCookie(res: Response, token: string, config: AppConfig): void {
  res.cookie(CUSTOMER_SESSION_COOKIE, token, { ...options(config), maxAge: SESSION_MAX_MS });
}

export function clearCustomerSessionCookie(res: Response, config: AppConfig): void {
  res.clearCookie(CUSTOMER_SESSION_COOKIE, options(config));
}
