import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { Receipt } from "../../shared/billing.service";
import { TestBadge } from "../../shared/test-badge";
import { useAddOnText } from "../../shared/use-add-on-text";
import { useLineText } from "../../shared/use-line-text";
import { BillLines } from "../../shared/bill-lines";
import { useBillingFormat } from "../../shared/use-billing-format";
import { useReceipt } from "./use-receipt";

/** A refund can be asked for a paid charge with money left on it, and no request yet. */
export const canAskRefund = (receipt: Receipt) =>
  receipt.kind === "charge" &&
  receipt.status === "succeeded" &&
  receipt.refundRequest == null &&
  receipt.refunded < receipt.amount;

/** One payment's receipt, with the VAT note and the test label. The owner only. UI only. */
export function ReceiptPage({
  accountId,
  paymentId,
  refund,
}: {
  accountId: string;
  paymentId: string;
  refund: ReactNode;
}) {
  const { t } = useT();
  const { money, date, text } = useBillingFormat();
  const addOnText = useAddOnText();
  const lineText = useLineText();
  const { receipt, stillWaiting } = useReceipt(accountId, paymentId);

  if (receipt.isPending) return <PageLoader label={t("billing.loading")} />;
  if (receipt.error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{t(errorKeyOf(receipt.error))}</AlertDescription>
      </Alert>
    );
  }
  const r = receipt.data;
  // A plan paid with extras: each part of the amount, apart.
  const plan = r.lines.find((line) => line.feature === null);
  const rows: [string, string][] = [[t("billing.payments.date"), date(r.settledAt ?? r.createdAt)]];
  if (r.addOn) rows.push([t("billing.payments.what"), addOnText(r.addOn)]);
  if (r.customDesign) rows.push([t("billing.payments.what"), t("billing.payments.customDesign")]);
  // A line bought inside a period: one row for each slot it paid for.
  if (!r.packageName)
    for (const line of r.lines) {
      const paid = lineText(line);
      if (paid) rows.push([t("billing.payments.what"), paid]);
    }
  if (r.packageName && r.period)
    rows.push([
      t("billing.payments.what"),
      t("billing.receipt.for", {
        package: text(r.packageName),
        period: t(`billing.period.${r.period}`),
      }),
    ]);
  if (r.periodStartsAt && r.periodEndsAt)
    rows.push([
      "",
      t("billing.receipt.dates", { start: date(r.periodStartsAt), end: date(r.periodEndsAt) }),
    ]);

  return (
    <section className="max-w-2xl space-y-6">
      <div className="space-y-1">
        <Link
          to="/accounts/$accountId/billing/payments"
          params={{ accountId }}
          className="text-[13px] font-semibold underline-offset-4 hover:underline"
        >
          {t("billing.receipt.back")}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl font-semibold">
            {r.receiptNumber
              ? t("billing.receipt.title", { number: r.receiptNumber })
              : t("billing.receipt.untitled")}
          </h1>
          <TestBadge simulated={r.simulated} />
        </div>
      </div>
      <Card>
        <CardContent className="space-y-4 pt-6">
          <p className="text-3xl font-semibold">
            {r.kind === "refund" ? `−${money(r.amount, r.currency)}` : money(r.amount, r.currency)}
          </p>
          {r.status === "pending" && (
            <Alert>
              <AlertDescription className="space-y-3">
                <p>{t(stillWaiting ? "billing.receipt.pendingStill" : "billing.receipt.pending")}</p>
                {r.checkoutUrl && (
                  <Button asChild variant="outline" size="sm">
                    <a href={r.checkoutUrl}>{t("billing.next.continue")}</a>
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          )}
          {r.status === "failed" && (
            <Alert variant="destructive">
              <AlertDescription>{t("billing.receipt.failed")}</AlertDescription>
            </Alert>
          )}
          <dl className="space-y-1">
            {rows.map(([label, value]) => (
              <div key={`${label}-${value}`} className="flex flex-wrap gap-2">
                {label && <dt className="text-muted-foreground">{label}:</dt>}
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {plan && r.lines.length > 1 && (
            <dl aria-label={t("billing.receipt.parts")} className="space-y-1 border-t pt-4">
              <div className="flex justify-between gap-3">
                <dt>{t("billing.lines.renewal.plan")}</dt>
                <dd className="shrink-0 tabular-nums">{money(plan.amount, r.currency)}</dd>
              </div>
              <BillLines lines={r.lines} currency={r.currency} />
            </dl>
          )}
          {r.refunded > 0 && (
            <p>{t("billing.receipt.refunded", { amount: money(r.refunded, r.currency) })}</p>
          )}
          {r.vatNote && <p className="text-[13px] text-muted-foreground">{text(r.vatNote)}</p>}
          {r.simulated && (
            <p className="text-[13px] text-muted-foreground">{t("billing.test.note")}</p>
          )}
          {r.refundRequest && (
            <p className="font-semibold">
              {t(`billing.refund.state.${r.refundRequest.status}`, {
                date: date(r.refundRequest.createdAt),
              })}
            </p>
          )}
          {canAskRefund(r) && refund}
        </CardContent>
      </Card>
    </section>
  );
}
