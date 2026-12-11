import { createHash, timingSafeEqual } from "node:crypto";

export type SetupAccess = "allowed" | "closed" | "token_invalid";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Who may run first-time setup (docs/features/first-time-setup.md):
 * locally anyone; on a server only with the configured SETUP_TOKEN, and nobody when none is configured.
 * Digests of equal length make the comparison constant-time whatever the token lengths.
 */
export function checkSetupAccess(options: { isLocal: boolean; configured?: string; given?: string }): SetupAccess {
  if (options.isLocal) return "allowed";
  if (!options.configured) return "closed";
  if (!options.given) return "token_invalid";
  return timingSafeEqual(digest(options.configured), digest(options.given)) ? "allowed" : "token_invalid";
}
