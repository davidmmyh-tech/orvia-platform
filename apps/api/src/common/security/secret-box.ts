import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Seals a small secret (a store's gateway keys) with AES-256-GCM under a 32-byte key
 * (STORE_SECRETS_KEY). The sealed form is `v<version>.<iv>.<tag>.<text>` in base64url: the version
 * names the key, so a later key can stand beside the old one while stores are sealed again.
 * Opening checks the tag: a changed byte, or another key, fails instead of answering garbage.
 */
export const SECRET_BOX_VERSION = 1;

export function sealSecret(plain: string, key: Buffer, version = SECRET_BOX_VERSION): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const text = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [`v${version}`, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), text.toString("base64url")].join(".");
}

/** The secret, or null when the box is not one this key sealed (another key, changed bytes, another shape). */
export function openSecret(sealed: string, key: Buffer): string | null {
  const [version, iv, tag, text] = sealed.split(".");
  if (!version?.startsWith("v") || !iv || !tag || text === undefined) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(text, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** The version a box was sealed under, to find the stores to seal again after a key changes. */
export const sealedVersion = (sealed: string): number | null => {
  const match = /^v(\d+)\./.exec(sealed);
  return match ? Number(match[1]) : null;
};
