import type { StaffAlert } from "./alerts.service";

const usd = (value: unknown): string => (typeof value === "number" ? `$${(value / 1_000_000).toFixed(2)}` : "an unknown amount");
/** One call's cost, to a millionth. */
const usdExact = (value: unknown): string => (typeof value === "number" ? `$${(value / 1_000_000).toFixed(6)}` : "an unknown amount");
const word = (value: unknown, otherwise: string): string => (typeof value === "string" && value !== "" ? value : otherwise);

/** What each alert says. The API sends the kind and its numbers; the words are here. Pure. */
const TEXT: Record<StaffAlert["kind"], (detail: StaffAlert["detail"]) => string> = {
  ai_daily_cap_reached: (d) => `The daily AI cap was reached: ${usd(d.spentMicroUsd)} of ${usd(d.capMicroUsd)}. New AI actions are refused until the next day (UTC).`,
  ai_balance_low: (d) => `The AI provider balance is low: ${usd(d.balanceMicroUsd)}, below the alert level of ${usd(d.thresholdMicroUsd)}.`,
  ai_balance_empty: (d) => `The AI provider balance is empty (${usd(d.balanceMicroUsd)}). AI actions are refused until funds are added and the balance is read again.`,
  ai_balance_check_failed: (d) => `The AI provider balance could not be read (${typeof d.errorCode === "string" ? d.errorCode : "unknown error"}).`,
  ai_rate_changed: (d) => `The published prices of ${word(d.model, "a model")} changed. Per million tokens, input: ${usd(d.inputBefore)} to ${usd(d.inputAfter)}; output: ${usd(d.outputBefore)} to ${usd(d.outputAfter)}. Holds use the new prices from now.`,
  ai_media_price_changed: (d) => `The published prices of ${word(d.model, "a model")} changed. Its highest listed price went from ${usdExact(d.highestBefore)} to ${usdExact(d.highestAfter)}. Holds use the new prices from now.`,
  ai_rates_unreadable: (d) => `The prices of ${word(d.model, "a model")} could not be read (${word(d.errorCode, "unknown error")}). The prices last read stay in use.`,
  ai_cost_above_hold: (d) => `A call to ${word(d.model, "a model")} cost ${usdExact(d.costMicroUsd)}, more than the ${usdExact(d.holdMicroUsd)} held for it. The account was charged the real cost, down to a balance of zero at most.`,
  ai_call_refused: (d) => `The AI provider refused a call to ${word(d.model, "a model")} (${word(d.errorCode, "unknown error")}${typeof d.vendorCode === "string" ? `, ${d.vendorCode}` : ""}). The action failed and was not charged.`,
  ai_spend_mismatch: (d) => `AI cost does not match the provider's bill for ${word(d.day, "a day")}, ${word(d.model, "a model")}: Orvistra counted ${usd(d.oursMicroUsd)}, the provider billed ${usd(d.theirsMicroUsd)}.`,
};

export const alertText = (alert: StaffAlert): string => TEXT[alert.kind](alert.detail);

/** An alert that stops something is shown as an error; one that only warns, as a warning. */
export const alertTone = (alert: StaffAlert): "destructive" | "warning" => (alert.kind === "ai_daily_cap_reached" || alert.kind === "ai_balance_empty" ? "destructive" : "warning");
