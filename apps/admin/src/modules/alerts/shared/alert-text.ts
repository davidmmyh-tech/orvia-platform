import type { StaffAlert } from "./alerts.service";

const usd = (value: unknown): string => (typeof value === "number" ? `$${(value / 1_000_000).toFixed(2)}` : "an unknown amount");

/** What each alert says. The API sends the kind and its numbers; the words are here. Pure. */
const TEXT: Record<StaffAlert["kind"], (detail: StaffAlert["detail"]) => string> = {
  ai_daily_cap_reached: (d) => `The daily AI cap was reached: ${usd(d.spentMicroUsd)} of ${usd(d.capMicroUsd)}. New AI actions are refused until the next day (UTC).`,
  ai_balance_low: (d) => `The AI provider balance is low: ${usd(d.balanceMicroUsd)}, below the alert level of ${usd(d.thresholdMicroUsd)}.`,
  ai_balance_empty: (d) => `The AI provider balance is empty (${usd(d.balanceMicroUsd)}). AI actions are refused until funds are added and the balance is read again.`,
  ai_balance_check_failed: (d) => `The AI provider balance could not be read (${typeof d.errorCode === "string" ? d.errorCode : "unknown error"}).`,
};

export const alertText = (alert: StaffAlert): string => TEXT[alert.kind](alert.detail);

/** An alert that stops something is shown as an error; one that only warns, as a warning. */
export const alertTone = (alert: StaffAlert): "destructive" | "warning" => (alert.kind === "ai_daily_cap_reached" || alert.kind === "ai_balance_empty" ? "destructive" : "warning");
