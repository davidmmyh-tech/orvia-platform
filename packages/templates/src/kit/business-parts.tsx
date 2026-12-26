import { addressLine, areaLine, type BusinessContact, hasContact, hasHours, hoursRows, readableNumber, telHref, whatsappHref } from "./business.ts";
import type { Language } from "./localized.ts";
import type { StoreTextKey } from "./view-types.ts";

/**
 * How the business is reached, drawn for a store's pages (docs/features/business-details.md):
 * only what it lets the public know, as the platform handed it (`facts.contact`). The words are
 * the platform's, the same in every template; the look is the template's, through the classes it
 * passes. Markup only, with real links (`tel:`, `mailto:`, WhatsApp, the map), so it works with
 * no script.
 */

interface Look {
  /** The list itself. */
  className?: string;
  /** One row: a label and its value. */
  row?: string;
  label?: string;
  value?: string;
  link?: string;
}

const CARD: Required<Look> = {
  className: "divide-y divide-s-line rounded-store border border-s-line",
  row: "flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-4",
  label: "font-semibold",
  value: "text-s-muted",
  link: "text-s-link underline underline-offset-4",
};

/** The contact page's list: phone, WhatsApp, email, the address with its map, the hours. Nothing when the business gave none. */
export function ContactDetails({ contact, language, text, look = {} }: { contact: BusinessContact | null | undefined; language: Language; text: (key: StoreTextKey) => string; look?: Look }) {
  if (!hasContact(contact)) return null;
  const at = { ...CARD, ...look };
  return (
    <dl className={at.className} data-contact="details">
      {contact.phone && (
        <div className={at.row}>
          <dt className={at.label}>{text("contact.phone")}</dt>
          <dd className={at.value}>
            <a href={telHref(contact.phone)} className={at.link}>
              <bdi dir="ltr">{readableNumber(contact.phone)}</bdi>
            </a>
          </dd>
        </div>
      )}
      {contact.whatsapp && (
        <div className={at.row}>
          <dt className={at.label}>{text("contact.whatsapp")}</dt>
          <dd className={at.value}>
            <a href={whatsappHref(contact.whatsapp)} target="_blank" rel="noopener noreferrer" className={at.link}>
              <bdi dir="ltr">{readableNumber(contact.whatsapp)}</bdi>
            </a>
          </dd>
        </div>
      )}
      {contact.email && (
        <div className={at.row}>
          <dt className={at.label}>{text("contact.email")}</dt>
          <dd className={at.value}>
            <a href={`mailto:${contact.email}`} className={at.link}>
              <bdi dir="ltr">{contact.email}</bdi>
            </a>
          </dd>
        </div>
      )}
      {contact.address && (
        <div className={at.row}>
          <dt className={at.label}>{text("contact.address")}</dt>
          <dd className={`${at.value} space-y-1`}>
            <p>
              <bdi>{addressLine(contact.address, language)}</bdi>
            </p>
            {contact.address.mapsLink && (
              <p>
                <a href={contact.address.mapsLink} target="_blank" rel="noopener noreferrer" className={at.link}>
                  {text("contact.map")}
                </a>
              </p>
            )}
          </dd>
        </div>
      )}
      {hasHours(contact.hours) && (
        <div className={at.row}>
          <dt className={at.label}>{text("contact.hours")}</dt>
          <dd className={at.value}>
            <ul className="space-y-1">
              {hoursRows(contact.hours, language).map((row) => (
                <li key={row.days} className="flex flex-wrap justify-between gap-x-6">
                  <span>{row.days}</span>
                  {row.spans.length === 0 ? <span>{text("contact.closed")}</span> : <bdi dir="ltr">{row.spans.map((span) => `${span.from} – ${span.to}`).join(", ")}</bdi>}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
    </dl>
  );
}

/** A footer's short version: the phone, the email and where the business is (its area and governorate), each on its own. Nothing when there is none of them. */
export function ContactLine({ contact, language, text, className = "", item = "", link = "" }: { contact: BusinessContact | null | undefined; language: Language; text: (key: StoreTextKey) => string; className?: string; item?: string; link?: string }) {
  if (!contact || !(contact.phone || contact.email || contact.address)) return null;
  return (
    <ul aria-label={text("contact.label")} className={className} data-contact="line">
      {contact.phone && (
        <li className={item}>
          <a href={telHref(contact.phone)} className={link}>
            <bdi dir="ltr">{readableNumber(contact.phone)}</bdi>
          </a>
        </li>
      )}
      {contact.email && (
        <li className={item}>
          <a href={`mailto:${contact.email}`} className={link}>
            <bdi dir="ltr">{contact.email}</bdi>
          </a>
        </li>
      )}
      {contact.address && <li className={item}>{areaLine(contact.address, language)}</li>}
    </ul>
  );
}
