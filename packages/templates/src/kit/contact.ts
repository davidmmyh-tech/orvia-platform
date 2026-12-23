/**
 * What a shopper's message to a store holds (docs/features/sites/messages.md), checked before it is
 * sent so the person sees what is wrong at once. It mirrors the API's `CreateStoreMessageDto` and
 * `contactOf` (`modules/core/inbox/domain/message-rules.ts`), which still decide. Pure.
 */
import { phoneOf } from "./checkout.ts";
import type { Language } from "./localized.ts";

export const CONTACT_KINDS = ["question", "feedback", "complaint"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

/** Mirrors the API's `MESSAGE_BOUNDS`. */
export const CONTACT_BOUNDS = { body: 2000, name: 120, email: 254, phone: 32 } as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ContactInput {
  kind: string;
  body: string;
  name: string;
  email: string;
  phone: string;
}

export type ContactField = "kind" | "body" | "email" | "phone";
export interface ContactProblem {
  field: ContactField;
  rule: "required" | "invalid";
}

export const isContactKind = (value: string): value is ContactKind => (CONTACT_KINDS as readonly string[]).includes(value);

/** `country`: the store's (`StoreFacts.country`): its phone numbers are read as checkout reads them. */
export function contactProblems({ kind, body, email, phone }: ContactInput, country: string): ContactProblem[] {
  const problems: ContactProblem[] = [];
  if (!isContactKind(kind)) problems.push({ field: "kind", rule: "required" });
  if (!body.trim()) problems.push({ field: "body", rule: "required" });
  return [...problems, ...reachProblems({ email, phone }, country)];
}

/** How to reach the shopper: an email or a phone, at least one, each in its shape. Also the chat's "leave a contact". */
export function reachProblems({ email, phone }: { email: string; phone: string }, country: string): ContactProblem[] {
  const problems: ContactProblem[] = [];
  const address = email.trim();
  const number = phone.trim();
  if (!address && !number) problems.push({ field: "email", rule: "required" });
  if (address && (address.length > CONTACT_BOUNDS.email || !EMAIL.test(address))) problems.push({ field: "email", rule: "invalid" });
  if (number && (number.length > CONTACT_BOUNDS.phone || !phoneOf(country, number))) problems.push({ field: "phone", rule: "invalid" });
  return problems;
}

/** The body the API takes: empty fields are left out, long ones cut to what it keeps. */
export function contactBody({ kind, body, name, email, phone }: ContactInput, language: Language, source?: ContactSource): Record<string, string> {
  const optional = { name: name.trim().slice(0, CONTACT_BOUNDS.name), email: email.trim(), phone: phone.trim(), source: source ?? "" };
  return { kind, body: body.trim().slice(0, CONTACT_BOUNDS.body), language, ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value)) };
}

/** The API's refusal of a field, as the form shows it; anything else is the form's own failure. */
export function problemsFromApi(details: unknown): ContactProblem[] {
  if (!Array.isArray(details)) return [];
  return details.flatMap((item: { field?: unknown; rule?: unknown }) => {
    const field = item.field;
    if (field !== "kind" && field !== "body" && field !== "email" && field !== "phone") return [];
    return [{ field, rule: item.rule === "required" ? "required" : "invalid" } satisfies ContactProblem];
  });
}

/** The form's words, in the page's language: the platform's, the same in every template. */
export interface ContactWords {
  title: string;
  intro: string;
  kindLabel: string;
  kinds: Record<ContactKind, string>;
  kindRequired: string;
  bodyLabel: string;
  bodyRequired: string;
  nameLabel: string;
  emailLabel: string;
  phoneLabel: string;
  reachHint: string;
  reachRequired: string;
  emailInvalid: string;
  phoneInvalid: string;
  send: string;
  doneTitle: string;
  doneText: string;
  another: string;
  failed: string;
  tooMany: string;
  closed: string;
  sample: string;
}

/**
 * The form as a page hands it: where it sends (null in a preview or a sample store, where it is
 * drawn and sends nothing), the page's language, the store's country, and its words.
 */
/** Where the form is: the contact page, or the chat bubble while the store is away. */
export type ContactSource = "contact" | "chat_away";

export interface ContactFormView {
  action: string | null;
  language: Language;
  country: string;
  words: ContactWords;
  /** Default `contact`. `chat_away` in the chat bubble: told to the API, and the form's ids are its own. */
  source?: ContactSource;
}
