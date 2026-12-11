/** Stored lowercase, so sign-in ignores case. */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}
