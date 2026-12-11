/** Emails are stored lowercase and trimmed, and compared that way. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}
