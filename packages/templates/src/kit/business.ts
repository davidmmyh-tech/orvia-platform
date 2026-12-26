/**
 * How a business is reached and where it is (docs/features/business-details.md), as everything
 * that shows it reads it: the API (which checks what is typed and decides what is public), the
 * dashboard's form (which says what is wrong before sending) and a store's pages (which draw what
 * they are handed). The places are the checkout's own list (`placesOf`), read each time and never
 * copied. Pure.
 */
import { WEEKDAYS } from "./chat-hours.ts";
import { CHECKOUT_BOUNDS, latinDigits, OTHER_AREA, phoneOf, placesOf } from "./checkout.ts";
import type { Language } from "./localized.ts";
import type { Place } from "./places-eg.ts";

export const BUSINESS_BOUNDS = {
  phone: CHECKOUT_BOUNDS.phone,
  email: CHECKOUT_BOUNDS.email,
  /** The street, building and floor: one line, as an order's address has. */
  street: CHECKOUT_BOUNDS.line,
  /** An area the list does not have, typed. */
  area: CHECKOUT_BOUNDS.place,
  landmark: 120,
  mapsLink: 500,
} as const;

/**
 * The map services a pasted link may lead to, each with the path its maps are under. A link on a
 * store's page is followed by shoppers under the platform's own words, so it is one of these and
 * nothing else (Google's own site also forwards to any address and hosts anyone's pages, so only
 * its maps are taken); the server never opens it. A host matches itself, with or without `www.`.
 */
const MAPS: ReadonlyArray<{ host: string; under?: string }> = [
  { host: "maps.app.goo.gl" },
  { host: "goo.gl", under: "/maps" },
  { host: "maps.google.com" },
  { host: "google.com", under: "/maps" },
  { host: "google.com.eg", under: "/maps" },
  { host: "maps.apple.com" },
  { host: "maps.apple" },
  { host: "openstreetmap.org" },
  { host: "osm.org" },
];
/** The same, as words: what the API's reference says. */
export const MAP_HOSTS: readonly string[] = MAPS.map(({ host, under }) => `${host}${under ?? ""}`);

/** A pasted map link as it is kept, or null when it is not an https link to one of `MAPS`. */
export function mapsLinkOf(text: string): string | null {
  const typed = text.trim();
  if (typed === "" || typed.length > BUSINESS_BOUNDS.mapsLink || /\s/.test(typed)) return null;
  let url: URL;
  try {
    url = new URL(typed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "" || url.port !== "") return null;
  const host = url.hostname.replace(/^www\./, "");
  return MAPS.some((map) => host === map.host && (!map.under || url.pathname === map.under || url.pathname.startsWith(`${map.under}/`))) ? url.toString() : null;
}

/** A business's address as it is shown: the places with their names in both languages, read from the list now. */
export interface BusinessAddress {
  governorate: Place;
  /** The listed area, or the typed one (`key` is `other`). */
  area: Place;
  street: string;
  landmark: string | null;
  mapsLink: string | null;
}

/** A week of hours as it is read: the shape a store's chat hours have (`chat-hours.ts`, weekday `0` Sunday to `6`), a day left out being closed. */
export interface BusinessHours {
  days: Record<string, Array<{ from: string; to: string }>>;
}

/**
 * What a business lets the public know of how to reach it: what a store's pages, the team's
 * pieces and the brief may show. `address` is null while the business keeps it private, whatever
 * it has typed; nothing of it (not its area, not its map) is then in here.
 */
export interface BusinessContact {
  /** `+` and digits. */
  phone: string | null;
  /** `+` and digits. */
  whatsapp: string | null;
  email: string | null;
  address: BusinessAddress | null;
  /** Opening hours per weekday, in the business's own time. Null: not said. */
  hours: BusinessHours | null;
}

export const NO_CONTACT: BusinessContact = { phone: null, whatsapp: null, email: null, address: null, hours: null };

/** Whether there is anything of it to show. */
export const hasContact = (contact: BusinessContact | null | undefined): contact is BusinessContact => Boolean(contact && (contact.phone || contact.whatsapp || contact.email || contact.address || contact.hours));

const WHATSAPP_LINK = /^https?:\/\/(www\.)?(wa\.me|api\.whatsapp\.com|whatsapp\.com)\//i;

/**
 * The brief's channels as they are shown beside the business's contact details: a business has one
 * WhatsApp on its pages, the number in its details, so while there is one a channel that is
 * WhatsApp too is left out. With none in the details, the channel's own is shown.
 */
export const channelsBeside = <T extends { channel: string; handle: string }>(facts: { channels: readonly T[]; contact?: BusinessContact | null }): T[] =>
  facts.contact?.whatsapp ? facts.channels.filter((item) => !item.channel.startsWith("whatsapp") && !WHATSAPP_LINK.test(item.handle.trim())) : [...facts.channels];

/** The places a stored address names, from the list as it is now; null when the governorate is no longer in it or the area is missing. */
export function placesOfAddress(country: string, stored: { governorate: string | null; area: string | null; areaText: string | null }): { governorate: Place; area: Place } | null {
  const governorate = placesOf(country)?.find((place) => place.key === stored.governorate);
  if (!governorate) return null;
  const typed = (stored.areaText ?? "").trim();
  const area = stored.area === OTHER_AREA ? (typed ? { key: OTHER_AREA, name: { en: typed, ar: typed } } : null) : (governorate.areas.find((place) => place.key === stored.area) ?? null);
  return area ? { governorate: { key: governorate.key, name: governorate.name }, area: { key: area.key, name: area.name } } : null;
}

const COMMA: Record<Language, string> = { en: ", ", ar: "، " };

/** Where the business is, in one short line: its area and governorate, in the language drawn. What goes on a picture. */
export const areaLine = (address: Pick<BusinessAddress, "governorate" | "area">, language: Language): string => [address.area.name[language], address.governorate.name[language]].join(COMMA[language]);

/** The whole address in one line: street, landmark, area, governorate. */
export const addressLine = (address: BusinessAddress, language: Language): string => [address.street, address.landmark, address.area.name[language], address.governorate.name[language]].filter(Boolean).join(COMMA[language]);

/**
 * An Egyptian landline after its `+20`: the area code, then the local number. The capital's area
 * (2: Cairo, Giza, Qalyubia) has 8 digits after it and Alexandria's (3) has 7; every other area code
 * has two digits and 7 after it, with 6 still in use beside 7 in areas 13, 15 and 57.
 * Sources (2026-12-26): the EG fixed-line pattern in Google's libphonenumber metadata, read whole,
 * which this one repeats; and the ITU's "Egypt (country code +20), Communication of 10.IX.2017"
 * (itu.int/dms_pub/itu-t/oth/02/02/T020200003E0004PDFE.pdf), read as a search engine quotes it (the
 * file itself could not be opened), which gives the same lengths for areas 2, 3, 40, 50, 62 and 88.
 */
const EG_LANDLINE = /^(?:(2)(\d{8})|(3)(\d{7})|(13)([23]\d{6})|(15|57)(\d{6,7})|(4[05-8]|5[05]|6[24-689]|8[2468]|9[235-7])(\d{7}))$/;

/** A landline's area code and local number, from its digits after `+20`; null when they are no landline. */
function landlineParts(national: string): { area: string; local: string } | null {
  const [area, local] = (EG_LANDLINE.exec(national) ?? []).slice(1).filter((part) => part !== undefined);
  return area && local ? { area, local } : null;
}

/**
 * A business's phone as it is kept, `+` and digits, or null when it is not one: a mobile, as
 * `phoneOf` reads it, or in Egypt a landline with its area code, written with its leading 0 or with
 * +20, 0020 or 20. One written with neither is refused: a Cairo number without its area code reads
 * as an Alexandria one with it. Only the business's own phone: a WhatsApp number and a shopper's
 * phone are mobiles (`phoneOf`).
 */
export function businessPhoneOf(country: string, text: string): string | null {
  const mobile = phoneOf(country, text);
  if (mobile || country !== "EG") return mobile;
  const national = /^(?:(?:\+20|0020|20)0?|0)([1-9]\d+)$/.exec(latinDigits(text))?.[1];
  return national && landlineParts(national) ? `+20${national}` : null;
}

/**
 * A kept number as a person reads it, in groups: `+20 100 123 4567`, `+20 2 2735 4433`,
 * `+20 40 333 4455`. The spaces do not break a line, and keep the groups in their order inside an
 * Arabic one. A number of another kind is written as it is kept.
 */
export function readableNumber(number: string): string {
  const national = /^\+20(\d+)$/.exec(number)?.[1];
  if (!national) return number;
  const mobile = /^(1[0125]\d)(\d{3})(\d{4})$/.exec(national);
  const landline = mobile ? null : landlineParts(national);
  const groups = mobile ? mobile.slice(1) : landline ? [landline.area, landline.local.slice(0, -4), landline.local.slice(-4)] : null;
  return groups ? ["+20", ...groups].join("\u00a0") : number;
}

/** A number as a link dials it. */
export const telHref = (phone: string): string => `tel:${phone}`;
/** A number as a WhatsApp chat opens with it. */
export const whatsappHref = (number: string): string => `https://wa.me/${number.replace(/\D/g, "")}`;

const LOCALE: Record<Language, string> = { en: "en", ar: "ar-EG" };
/** 2026-01-04 was a Sunday. */
const weekday = (day: number, language: Language): string => new Intl.DateTimeFormat(LOCALE[language], { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 4 + day)));

/** Whether any day of the week has hours. A week with none says nothing, and is kept as none. */
export const hasHours = (hours: BusinessHours | null | undefined): hours is BusinessHours => Boolean(hours && WEEKDAYS.some((day) => (hours.days[String(day)] ?? []).length > 0));

/** One row of a week of hours as it is read: a day or a run of days that keep the same hours, and those hours; `spans` empty is closed. */
export interface HoursRow {
  days: string;
  spans: Array<{ from: string; to: string }>;
}

/**
 * A week of hours as rows to read, from Saturday (the week as Egypt reads it): days in a row that
 * keep the same hours are one row ("Sunday – Thursday"). Times stay as typed, 24-hour.
 */
export function hoursRows(hours: BusinessHours, language: Language): HoursRow[] {
  const order = [6, 0, 1, 2, 3, 4, 5];
  const runs: Array<{ from: number; to: number; spans: HoursRow["spans"] }> = [];
  for (const day of order) {
    const spans = hours.days[String(day)] ?? [];
    const last = runs.at(-1);
    if (last && JSON.stringify(last.spans) === JSON.stringify(spans)) last.to = day;
    else runs.push({ from: day, to: day, spans });
  }
  return runs.map((run) => ({ days: run.from === run.to ? weekday(run.from, language) : `${weekday(run.from, language)} – ${weekday(run.to, language)}`, spans: run.spans }));
}
