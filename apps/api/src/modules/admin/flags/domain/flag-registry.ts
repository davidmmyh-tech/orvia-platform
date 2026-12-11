/**
 * Every feature flag, declared here so code can only ask for a flag that exists.
 * A flag is off until an admin turns it on. The admin app has a name and description
 * for each key, in English and Arabic.
 */
export const FLAG_KEYS = [
  /** Customer sign-up (docs/features/customer-accounts/sign-up-and-sign-in.md). Off: new sign-ups are refused. */
  "customer_signup",
] as const;

export type FlagKey = (typeof FLAG_KEYS)[number];

export const isFlagKey = (value: string): value is FlagKey => (FLAG_KEYS as readonly string[]).includes(value);
