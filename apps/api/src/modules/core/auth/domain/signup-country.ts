import { COUNTRY } from "@orvistra/content";

/**
 * Sign-up from Egypt only (plan 14): the visitor's country is Cloudflare's, in front of the server
 * (the tunnel is the one way in). Checked, never stored or logged. A VPN gets past it; accepted.
 */
export const COUNTRY_HEADER = "cf-ipcountry";

/**
 * Whether a sign-up may start from where the request came. With no header (no Cloudflare: locally,
 * in tests) SIGNUP_DEV_COUNTRY stands in; the environment refuses it in production, so there a
 * missing header is refused. Cloudflare's own codes (XX unknown, T1 Tor) are not Egypt. Pure.
 */
export function signupCountryAllowed(header: string | undefined, devCountry: string | undefined): boolean {
  const country = header?.trim() || devCountry;
  return country?.toUpperCase() === COUNTRY;
}
