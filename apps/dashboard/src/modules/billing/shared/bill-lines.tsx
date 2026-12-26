import { formatNumber, groupCreditBlocks } from "@orvistra/content";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { Payment } from "./billing.service";
import { useBillingFormat } from "./use-billing-format";

type Line = Pick<Payment["lines"][number], "feature" | "amount" | "credits" | "workspaceName">;

/**
 * What is charged next to a plan, a row each with its amount as the API answered it: a slot with
 * the workspace it is for, and the extra credits as one row. The plan's own line is not among them.
 */
export function useBillRows() {
  const { t, locale } = useT();
  const { money } = useBillingFormat();
  return (lines: readonly Line[], currency: string): { id: string; label: ReactNode; amount: string }[] =>
    groupCreditBlocks(lines).flatMap((line, index) =>
      line.feature
        ? [
            {
              id: String(index),
              label:
                line.feature === "aiCredits" ? (
                  t("billing.lines.paid.credits", { count: formatNumber(line.credits ?? 0, locale) })
                ) : (
                  <>
                    {t(`billing.lines.paid.${line.feature}`)}
                    <span className="text-muted-foreground">{` · ${line.workspaceName ?? t("billing.lines.free")}`}</span>
                  </>
                ),
              amount: money(line.amount, currency),
            },
          ]
        : [],
    );
}

/** Those rows, inside a `<dl>`. No total. */
export function BillLines({ lines, currency }: { lines: readonly Line[]; currency: string }) {
  const rows = useBillRows();
  return rows(lines, currency).map(({ id, label, amount }) => (
    <div key={id} className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd className="shrink-0 tabular-nums">{amount}</dd>
    </div>
  ));
}
