import { randomBytes } from "node:crypto";

/**
 * A store's preview link (docs/features/sites/preview.md): the token and the address it makes.
 * The token is the whole secret: 32 random bytes, written as 43 URL-safe characters.
 */
const PREVIEW_TOKEN_BYTES = 32;
const PREVIEW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const newPreviewToken = (): string => randomBytes(PREVIEW_TOKEN_BYTES).toString("base64url");

/** The shape of a token. A filter before the database is asked; the sites app mirrors it. */
export const isPreviewToken = (value: string): boolean => PREVIEW_TOKEN_PATTERN.test(value);

/** The preview's address: the token is the first segment on the preview host. */
export const previewUrl = (base: string, token: string): string => `${base.replace(/\/+$/, "")}/${token}`;
