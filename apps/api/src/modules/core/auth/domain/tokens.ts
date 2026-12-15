/**
 * The tokens in emailed links: how long each kind lives, making one, and hashing it. Only the hash is
 * stored.
 */
import { createHash, randomBytes } from "node:crypto";

/** Verification links work 24 hours; reset and email-change links 1 hour. */
export const VERIFY_TOKEN_MS = 24 * 60 * 60 * 1000;
export const RESET_TOKEN_MS = 60 * 60 * 1000;
export const EMAIL_CHANGE_TOKEN_MS = 60 * 60 * 1000;
/** Invite links work 7 days (members-and-workspaces.md). */
export const INVITE_TOKEN_MS = 7 * 24 * 60 * 60 * 1000;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Only the hash is stored. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

/** 32 random bytes for a link, and the hash to store. */
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

/** A token that cannot be one of ours is refused before any lookup. */
export function looksLikeToken(value: string): boolean {
  return TOKEN_PATTERN.test(value);
}
