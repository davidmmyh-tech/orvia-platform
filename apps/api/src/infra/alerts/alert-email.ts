import type { StaffAlertKindName } from "./staff-alerts";

const usd = (microUsd: unknown): string => (typeof microUsd === "number" ? `$${(microUsd / 1_000_000).toFixed(2)}` : "an unknown amount");

type Copy = { subject: string; lines: string[] };

/** The alert emails, in English: staff only (the admin is English only). Numbers come from the alert's detail. */
const COPY: Record<StaffAlertKindName, (detail: Record<string, unknown>) => Copy> = {
  ai_daily_cap_reached: (d) => ({
    subject: "Orvia: the daily AI cap was reached",
    lines: [`AI cost ${usd(d.spentMicroUsd)} today, and the daily cap is ${usd(d.capMicroUsd)}.`, "New AI actions are refused until the next day (UTC). Actions already running finish.", "To allow more today, raise the cap in the admin, under AI."],
  }),
  ai_balance_low: (d) => ({
    subject: "Orvia: the AI provider balance is low",
    lines: [`The balance at the AI provider is ${usd(d.balanceMicroUsd)}, below the alert level of ${usd(d.thresholdMicroUsd)}.`, "Add funds at the provider before it runs out. AI keeps working until then."],
  }),
  ai_balance_empty: (d) => ({
    subject: "Orvia: the AI provider balance is empty",
    lines: [`The balance at the AI provider is ${usd(d.balanceMicroUsd)}.`, "AI actions are refused until funds are added and the balance is read again (within the hour)."],
  }),
  ai_balance_check_failed: (d) => ({
    subject: "Orvia: the AI provider balance could not be read",
    lines: [`Reading the balance at the AI provider failed (${typeof d.errorCode === "string" ? d.errorCode : "unknown error"}).`, "AI keeps working on the last balance read. Check the provider's API key and status."],
  }),
};

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function alertEmail(kind: StaffAlertKindName, detail: Record<string, unknown>): { subject: string; html: string; text: string } {
  const { subject, lines } = COPY[kind](detail);
  return { subject, text: lines.join("\n\n"), html: lines.map((line) => `<p>${escape(line)}</p>`).join("") };
}
