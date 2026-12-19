/**
 * The email staff admins get for an alert: its subject and text by kind, with amounts in US dollars.
 * English only, like the admin.
 */
import type { StaffAlertKindName } from "./staff-alerts";

const usd = (microUsd: unknown): string => (typeof microUsd === "number" ? `$${(microUsd / 1_000_000).toFixed(2)}` : "an unknown amount");
/** Small amounts: one call's cost, to a millionth. */
const usdExact = (microUsd: unknown): string => (typeof microUsd === "number" ? `$${(microUsd / 1_000_000).toFixed(6)}` : "an unknown amount");
const word = (value: unknown, otherwise: string): string => (typeof value === "string" && value !== "" ? value : otherwise);

type Copy = { subject: string; lines: string[] };

/** The alert emails, in English: staff only (the admin is English only). Numbers come from the alert's detail. */
const COPY: Record<StaffAlertKindName, (detail: Record<string, unknown>) => Copy> = {
  ai_daily_cap_reached: (d) => ({
    subject: "Orvistra: the daily AI cap was reached",
    lines: [`AI cost ${usd(d.spentMicroUsd)} today, and the daily cap is ${usd(d.capMicroUsd)}.`, "New AI actions are refused until the next day (UTC). Actions already running finish.", "To allow more today, raise the cap in the admin, under AI."],
  }),
  ai_balance_low: (d) => ({
    subject: "Orvistra: the AI provider balance is low",
    lines: [`The balance at the AI provider is ${usd(d.balanceMicroUsd)}, below the alert level of ${usd(d.thresholdMicroUsd)}.`, "Add funds at the provider before it runs out. AI keeps working until then."],
  }),
  ai_balance_empty: (d) => ({
    subject: "Orvistra: the AI provider balance is empty",
    lines: [`The balance at the AI provider is ${usd(d.balanceMicroUsd)}.`, "AI actions are refused until funds are added and the balance is read again (within the hour)."],
  }),
  ai_balance_check_failed: (d) => ({
    subject: "Orvistra: the AI provider balance could not be read",
    lines: [`Reading the balance at the AI provider failed (${typeof d.errorCode === "string" ? d.errorCode : "unknown error"}).`, "AI keeps working on the last balance read. Check the provider's API key and status."],
  }),
  ai_rate_changed: (d) => ({
    subject: "Orvistra: an AI model's price changed",
    lines: [
      `The provider's published prices for ${word(d.model, "a model")} changed.`,
      `Per million tokens, input: ${usd(d.inputBefore)} to ${usd(d.inputAfter)}; output: ${usd(d.outputBefore)} to ${usd(d.outputAfter)}.`,
      "Holds use the new prices from now. Check what one credit covers in the admin, under AI.",
    ],
  }),
  ai_media_price_changed: (d) => ({
    subject: "Orvistra: an AI media model's price changed",
    lines: [
      `The provider's published prices for ${word(d.model, "a model")} changed.`,
      `Its highest listed price went from ${usdExact(d.highestBefore)} to ${usdExact(d.highestAfter)}.`,
      "Holds use the new prices from now. See the price list in the admin, under AI.",
    ],
  }),
  ai_rates_unreadable: (d) => ({
    subject: "Orvistra: an AI model's prices could not be read",
    lines: [`Reading the provider's prices for ${word(d.model, "a model")} failed (${word(d.errorCode, "unknown error")}).`, "AI keeps working on the prices last read. If none were ever read for this model, AI actions are refused."],
  }),
  ai_cost_above_hold: (d) => ({
    subject: "Orvistra: an AI call cost more than was held",
    lines: [`A call to ${word(d.model, "a model")} cost ${usdExact(d.costMicroUsd)}, and ${usdExact(d.holdMicroUsd)} was held for it.`, "The account was charged the real cost, down to a balance of zero at most.", "Holds are meant to cover every call: check the model's prices and the input estimate."],
  }),
  ai_call_refused: (d) => ({
    subject: "Orvistra: the AI provider refused a call",
    lines: [`The AI provider refused a call to ${word(d.model, "a model")} (${word(d.errorCode, "unknown error")}${typeof d.vendorCode === "string" ? `, ${d.vendorCode}` : ""}).`, "This is a fault in the request or the setup, not in what the person wrote. The action failed and was not charged."],
  }),
  ai_spend_mismatch: (d) => ({
    subject: "Orvistra: AI cost does not match the provider's bill",
    lines: [`On ${word(d.day, "a day")}, ${word(d.model, "a model")}: Orvistra counted ${usd(d.oursMicroUsd)} and the provider billed ${usd(d.theirsMicroUsd)}.`, "Check the day's calls in the provider's dashboard against the admin's numbers."],
  }),
};

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function alertEmail(kind: StaffAlertKindName, detail: Record<string, unknown>): { subject: string; html: string; text: string } {
  const { subject, lines } = COPY[kind](detail);
  return { subject, text: lines.join("\n\n"), html: lines.map((line) => `<p>${escape(line)}</p>`).join("") };
}
