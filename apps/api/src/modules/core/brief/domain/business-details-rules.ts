/**
 * The rules of a business's details (docs/features/business-details.md): what may be typed, how it
 * is kept, and what of it is public. One address, private until the business shows it; a phone, a
 * WhatsApp number and an email are public once typed, since they are typed to be reached on. The
 * shapes and the checks shared with the dashboard and the stores live in `@orvistra/templates`
 * (`kit/business.ts`). Pure, so each rule is tested alone.
 */
import { COUNTRY } from "@orvistra/content";
import { addressLine, BUSINESS_BOUNDS, businessPhoneOf, type BusinessContact, type ChatHours, chatHoursSchema, hasHours, hoursRows, mapsLinkOf, NO_CONTACT, OTHER_AREA, phoneOf, placesOfAddress, readAddress } from "@orvistra/templates";
import { z } from "zod";
import { clean, type FieldProblem } from "./brief-rules";

/** The details as they are kept. An address is whole or absent: `governorate` null means none. */
export interface StoredDetails {
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  governorate: string | null;
  area: string | null;
  areaText: string | null;
  street: string | null;
  landmark: string | null;
  mapsLink: string | null;
  hours: ChatHours | null;
  showAddress: boolean;
}

export const NO_DETAILS: StoredDetails = { phone: null, whatsapp: null, email: null, governorate: null, area: null, areaText: null, street: null, landmark: null, mapsLink: null, hours: null, showAddress: false };

/** What a save sends. Everything replaces what was there; an empty or missing value clears it. */
export interface DetailsInput {
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  address?: { governorate: string; area: string; areaText?: string | null; street: string; landmark?: string | null; mapsLink?: string | null } | null;
  hours?: unknown;
  showAddress?: boolean;
}

const email = z.email();

/**
 * What was typed, as it is kept, or what is wrong with it by field. The phone is an Egyptian mobile
 * or a landline with its area code (`businessPhoneOf`); the WhatsApp number a mobile, read as the
 * store's order number is (`phoneOf`); both kept as `+` and digits. An address is a governorate and an area from the checkout's own list
 * (or "other", typed) with its street; a map link is an https link to a known map service; hours
 * with no day open are none. The address cannot be shown while there is none.
 */
export function readDetails(input: DetailsInput): { value: StoredDetails } | { problems: FieldProblem[] } {
  const problems: FieldProblem[] = [];
  const number = (field: "phone" | "whatsapp"): string | null => {
    const typed = clean(input[field]);
    if (typed === null) return null;
    const read = typed.length <= BUSINESS_BOUNDS.phone ? (field === "phone" ? businessPhoneOf : phoneOf)(COUNTRY, typed) : null;
    if (read === null) problems.push({ field, rule: "invalid" });
    return read;
  };
  const phone = number("phone");
  const whatsapp = number("whatsapp");
  const typedEmail = clean(input.email)?.toLowerCase() ?? null;
  if (typedEmail !== null && (typedEmail.length > BUSINESS_BOUNDS.email || !email.safeParse(typedEmail).success)) problems.push({ field: "email", rule: "invalid" });

  let place: Pick<StoredDetails, "governorate" | "area" | "areaText" | "street" | "landmark" | "mapsLink"> = { governorate: null, area: null, areaText: null, street: null, landmark: null, mapsLink: null };
  if (input.address) {
    const typed = input.address;
    const read = readAddress(COUNTRY, { governorate: typed.governorate, area: typed.area, areaText: typed.areaText ?? undefined, line: clean(typed.street) ?? "" });
    if ("problems" in read) for (const problem of read.problems) problems.push({ field: `address.${problem.field === "line" ? "street" : problem.field}`, rule: problem.problem });
    const landmark = clean(typed.landmark);
    if (landmark !== null && landmark.length > BUSINESS_BOUNDS.landmark) problems.push({ field: "address.landmark", rule: "too_long" });
    const link = clean(typed.mapsLink);
    const mapsLink = link === null ? null : mapsLinkOf(link);
    if (link !== null && mapsLink === null) problems.push({ field: "address.mapsLink", rule: "not_a_map" });
    if ("address" in read) {
      const other = read.address.area?.key === OTHER_AREA;
      place = { governorate: read.address.governorate!.key, area: read.address.area!.key, areaText: other ? read.address.area!.name.en : null, street: read.address.line, landmark, mapsLink };
    }
  }

  let hours: ChatHours | null = null;
  if (input.hours !== null && input.hours !== undefined) {
    const read = chatHoursSchema.safeParse(input.hours);
    if (!read.success) problems.push({ field: "hours", rule: "invalid" });
    else hours = hasHours(read.data) ? read.data : null;
  }

  const showAddress = input.showAddress === true;
  if (showAddress && !input.address) problems.push({ field: "showAddress", rule: "needs_address" });
  return problems.length > 0 ? { problems } : { value: { phone, whatsapp, email: typedEmail, ...place, hours, showAddress } };
}

/** Stored hours as they are, or none where they do not read. */
export const hoursOf = (stored: unknown): ChatHours | null => {
  const read = chatHoursSchema.safeParse(stored);
  return read.success && hasHours(read.data) ? read.data : null;
};

/**
 * What the public may know of a business's details: the one answer, for every reader (a store's
 * pages, what is put on a piece, the brief the team reads). The address is in it only while the
 * business shows it; off, nothing of the address is, not its area and not its map.
 */
export function publicContact(details: StoredDetails | null): BusinessContact {
  if (!details) return NO_CONTACT;
  const places = details.showAddress && details.street ? placesOfAddress(COUNTRY, details) : null;
  return {
    phone: details.phone,
    whatsapp: details.whatsapp,
    email: details.email,
    address: places ? { ...places, street: details.street!, landmark: details.landmark, mapsLink: details.mapsLink } : null,
    hours: details.hours,
  };
}

/** Which fields a save changed, by name: what its audit event says. Never a value. */
export function changedFields(before: StoredDetails, after: StoredDetails): string[] {
  const address = ["governorate", "area", "areaText", "street", "landmark", "mapsLink"] as const;
  const changed: string[] = (["phone", "whatsapp", "email"] as const).filter((field) => before[field] !== after[field]);
  if (address.some((field) => before[field] !== after[field])) changed.push("address");
  if (JSON.stringify(before.hours) !== JSON.stringify(after.hours)) changed.push("hours");
  if (before.showAddress !== after.showAddress) changed.push("showAddress");
  return changed;
}

/** The longest the hours may run in the brief: a week that does not group into a few rows is left to the store's page. */
const HOURS_ROWS_MAX = 4;

/**
 * The public contact as the team reads it in the compiled brief: a line each, only what is
 * public, in the brief's language. Empty when there is nothing. Bounded by the fields' own caps,
 * since it is said with every call.
 */
export function contactLines(contact: BusinessContact, language: "en" | "ar"): string[] {
  const l = language === "ar" ? { phone: "تليفون", whatsapp: "واتساب", email: "إيميل", address: "العنوان", map: "الخريطة", hours: "المواعيد", closed: "مقفول" } : { phone: "Phone", whatsapp: "WhatsApp", email: "Email", address: "Address", map: "Map", hours: "Hours", closed: "closed" };
  const lines: string[] = [];
  if (contact.phone) lines.push(`${l.phone}: ${contact.phone}`);
  if (contact.whatsapp) lines.push(`${l.whatsapp}: ${contact.whatsapp}`);
  if (contact.email) lines.push(`${l.email}: ${contact.email}`);
  if (contact.address) {
    lines.push(`${l.address}: ${addressLine(contact.address, language)}`);
    if (contact.address.mapsLink) lines.push(`${l.map}: ${contact.address.mapsLink}`);
  }
  if (contact.hours) {
    const rows = hoursRows(contact.hours, language);
    if (rows.length <= HOURS_ROWS_MAX) lines.push(`${l.hours}: ${rows.map((row) => `${row.days} ${row.spans.length > 0 ? row.spans.map((span) => `${span.from}-${span.to}`).join(", ") : l.closed}`).join("; ")}`);
  }
  return lines;
}
