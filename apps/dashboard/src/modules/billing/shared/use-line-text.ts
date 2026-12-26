import { formatNumber } from "@orvistra/content";
import { useT } from "@/lib/i18n";
import type { Payment } from "./billing.service";

type ChargedLine = Payment["lines"][number];

/**
 * What a payment's line paid for, in words (billing/renewing-lines.md): "Extra workspace, days
 * paid: 15". The plan's own line (no feature) has no text here: the payment names its package.
 * No markup.
 */
export function useLineText() {
  const { t, locale } = useT();
  return (line: ChargedLine): string | null => {
    if (!line.feature) return null;
    // Blocks of credits are only ever paid with a plan's period, never by themselves (BillLines).
    if (line.feature === "aiCredits") return null;
    const what = t(`billing.lines.paid.${line.feature}`);
    return line.days === null
      ? what
      : t("billing.lines.paid.days", { what, days: formatNumber(line.days, locale) });
  };
}
