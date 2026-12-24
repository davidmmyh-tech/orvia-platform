import type { Locale } from "@/generated/prisma/enums";
import { accountsEmails } from "./email-templates/accounts";
import { billingEmails } from "./email-templates/billing";
import { recoveryEmails } from "./email-templates/recovery";
import { signInEmails } from "./email-templates/sign-in";
import { sitesEmails } from "./email-templates/sites";
import { storesEmails } from "./email-templates/stores";
import { designsEmails } from "./email-templates/designs";
import { supportEmails } from "./email-templates/support";
import type { Catalog, Copy, EmailMessage } from "./email-templates/types";

export type { EmailMessage, EmailParams, EmailSender, EmailTemplate, StoreOrderMail } from "./email-templates/types";

/**
 * Customer emails, in English and Arabic. The one place the backend writes display text
 * (customer-accounts/README.md, Emails): the copy is in `email-templates/`, one file per area.
 * A template missing from every area fails the type check here.
 */
const catalog: Catalog = { ...signInEmails, ...accountsEmails, ...recoveryEmails, ...billingEmails, ...sitesEmails, ...storesEmails, ...supportEmails, ...designsEmails };

/** From packages/brand/src/tokens.css (emails cannot load CSS variables): ink, body text, blue, control radius. */
const BRAND = { ink: "#0f1222", body: "#3a3f55", blue: "#2f5bff", onBlue: "#ffffff", radius: "10px" };
const FONT = (locale: Locale) => (locale === "ar" ? "'IBM Plex Sans Arabic',Arial,sans-serif" : "Inter,Arial,sans-serif");

const escapeHtml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

/** Subject, HTML and plain text of one email. Values are escaped; Arabic is laid out right to left. */
export function renderEmail(message: Pick<EmailMessage, "template" | "locale" | "params">): { subject: string; html: string; text: string } {
  const build = catalog[message.template][message.locale] as (params: EmailMessage["params"]) => Copy;
  const copy = build(message.params);
  const dir = message.locale === "ar" ? "rtl" : "ltr";

  const paragraphs = copy.paragraphs.map((line) => `<p style="margin:0 0 16px">${escapeHtml(line)}</p>`);
  const button = copy.button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(copy.button.link)}" style="background:${BRAND.blue};color:${BRAND.onBlue};padding:12px 20px;border-radius:${BRAND.radius};text-decoration:none;display:inline-block">${escapeHtml(copy.button.label)}</a></p>`
    : "";
  const html = `<!doctype html><html lang="${message.locale}" dir="${dir}"><body style="font-family:${FONT(message.locale)};font-size:16px;line-height:1.5;color:${BRAND.body}"><div style="max-width:560px;margin:0 auto;padding:24px">${paragraphs[0] ?? ""}${paragraphs.slice(1, 2).join("")}${button}${paragraphs.slice(2).join("")}</div></body></html>`;

  const lines = [...copy.paragraphs.slice(0, 2), ...(copy.button ? [`${copy.button.label}: ${copy.button.link}`] : []), ...copy.paragraphs.slice(2)];
  return { subject: copy.subject, html, text: lines.join("\n\n") };
}
