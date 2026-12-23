/**
 * The secrets a shopper holds: the token in their cart's cookie, the one in an order's link
 * (docs/features/commerce/checkout.md) and the one in their chat's cookie (sites/messages.md). The API keeps only their SHA-256, so a copy of the
 * database opens no cart and no order's page.
 */
import { createHash, randomBytes } from "node:crypto";

const SECRET_BYTES = 32;
/** What a secret looks like when it comes back: anything else is not looked up. */
const SECRET = /^[A-Za-z0-9_-]{43}$/;

export const newSecret = (): string => randomBytes(SECRET_BYTES).toString("base64url");
export const isSecret = (value: string | null | undefined): value is string => typeof value === "string" && SECRET.test(value);
export const hashSecret = (secret: string): string => createHash("sha256").update(secret).digest("base64url");
