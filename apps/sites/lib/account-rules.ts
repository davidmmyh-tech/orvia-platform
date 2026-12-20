/**
 * A shopper's account on a store's pages (docs/features/commerce/shopper-accounts.md): its cookie,
 * the forms its pages post, and what went wrong said back. Pure.
 */

export const SHOPPER_COOKIE = "orvistra_shopper";
/** As long as the API keeps a session at most (`SESSION_MAX_MS`); it ends sooner when unused. */
export const SHOPPER_COOKIE_DAYS = 7;
/** What a session's token looks like (the API's): anything else is not sent on. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The API's bound on an email (`EMAIL_MAX`). */
const EMAIL_MAX = 254;

export const shopperToken = (cookie: string | undefined): string | null => (cookie && TOKEN.test(cookie) ? cookie : null);

/** The cookie that keeps a session, or forgets one (`token` null). Secure where the visitor came over https. */
export function shopperCookie(token: string | null, secure: boolean): string {
  const age = token ? SHOPPER_COOKIE_DAYS * 24 * 60 * 60 : 0;
  return [`${SHOPPER_COOKIE}=${token ?? ""}`, "Path=/", `Max-Age=${String(age)}`, "HttpOnly", "SameSite=Lax", ...(secure ? ["Secure"] : [])].join("; ");
}

export type AccountForm =
  | { kind: "ask"; email: string }
  | { kind: "signIn"; email: string; code: string }
  | { kind: "signOut" }
  | { kind: "removeAddress"; addressId: string }
  | { kind: "delete" };

/** What an account form posted, or null when it is not one of them. */
export function readAccountForm(form: FormData): AccountForm | null {
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const email = field("email");
  switch (field("kind")) {
    case "ask":
      return email && email.length <= EMAIL_MAX ? { kind: "ask", email } : null;
    case "signIn": {
      const code = field("code");
      return email && email.length <= EMAIL_MAX && code && code.length <= 20 ? { kind: "signIn", email, code } : null;
    }
    case "signOut":
      return { kind: "signOut" };
    case "removeAddress": {
      const addressId = field("addressId");
      return UUID.test(addressId) ? { kind: "removeAddress", addressId } : null;
    }
    case "delete":
      return field("confirm") === "yes" ? { kind: "delete" } : null;
    default:
      return null;
  }
}

export const ACCOUNT_PROBLEMS = ["code", "email", "tooMany", "signedOut", "closed", "failed"] as const;
export type AccountProblem = (typeof ACCOUNT_PROBLEMS)[number];

/** The API's answer as the page says it. */
export function accountProblemOf(status: number, errorCode: string | null | undefined): AccountProblem {
  if (status === 429 || errorCode === "rate_limited") return "tooMany";
  if (errorCode === "shopper_code_invalid") return "code";
  if (errorCode === "shopper_signed_out") return "signedOut";
  if (errorCode === "store_not_open") return "closed";
  if (errorCode === "validation_failed") return "email";
  return "failed";
}

/** What the account page is showing: a step of signing in, or a question before deleting. */
export type AccountStep = { step: "email" } | { step: "code"; email: string } | { step: "delete" };

/** The account page's address for a step, with what went wrong when anything did. `base`: the page in the shopper's language. */
export function accountStepAddress(base: string, step: AccountStep, problem?: AccountProblem): string {
  const query = new URLSearchParams();
  if (step.step === "code") {
    query.set("step", "code");
    query.set("email", step.email);
  }
  if (step.step === "delete") query.set("step", "delete");
  if (problem) query.set("problem", problem);
  const search = query.toString();
  return search ? `${base}?${search}` : base;
}

/** Reads the step back from the page's address. An unknown one is the first. */
export function readAccountStep(query: { step?: string; email?: string }): AccountStep {
  if (query.step === "code" && query.email && query.email.length <= EMAIL_MAX) return { step: "code", email: query.email };
  if (query.step === "delete") return { step: "delete" };
  return { step: "email" };
}

/** A saved address as a shopper reads it, in their language: the line, the area, the governorate or city. */
export function addressText(address: AccountAddressData["address"], say: (text: { en: string; ar: string }) => string): string {
  return [address.line, address.area ? say(address.area.name) : null, address.governorate ? say(address.governorate.name) : address.city].filter((part): part is string => Boolean(part)).join(", ");
}

export interface AccountAddressData {
  id: string;
  address: { governorate: { key: string; name: { en: string; ar: string } } | null; area: { key: string; name: { en: string; ar: string } } | null; city: string | null; line: string };
  input: { governorate?: string; area?: string; areaText?: string; city?: string; line?: string };
}

export interface AccountData {
  email: string;
  addresses: AccountAddressData[];
  orders: Array<{ reference: string; placedAt: string; status: string; total: number; currency: string; minorUnits: number; token: string | null }>;
}

/** The account page a form came from, in the shopper's language; anything else is the default language's. */
export function accountPageOf(value: FormDataEntryValue | null): { page: string; language: "en" | "ar" | null } {
  const text = typeof value === "string" ? value : "";
  const found = /^(?:\/(en|ar))?\/account$/.exec(text);
  return found ? { page: text, language: (found[1] as "en" | "ar" | undefined) ?? null } : { page: "/account", language: null };
}
