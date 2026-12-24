import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { paymentsQuery } from "../../shared/billing-queries";
import type { Payment } from "../../shared/billing.service";
import { TestBadge } from "../../shared/test-badge";
import { useAddOnText } from "../../shared/use-add-on-text";
import { useLineText } from "../../shared/use-line-text";
import { useBillingFormat } from "../../shared/use-billing-format";

const TONE = { pending: "info", succeeded: "ok", failed: "bad" } as const;

/** Every payment and refund of the account, newest first, each opening its receipt. The owner only. UI only. */
export function PaymentsPage({ accountId }: { accountId: string }) {
  const { t } = useT();
  const { money, date, text } = useBillingFormat();
  const payments = useQuery(paymentsQuery(accountId));
  const addOnText = useAddOnText();
  const lineText = useLineText();
  const what = (payment: Payment) =>
    payment.kind === "refund"
      ? t("billing.payments.refund")
      : payment.customDesign
        ? t("billing.payments.customDesign")
        : payment.addOn
          ? addOnText(payment.addOn)
          : payment.packageName && payment.period
            ? t("billing.receipt.for", {
                package: text(payment.packageName),
                period: t(`billing.period.${payment.period}`),
              })
            : // A line bought inside a period: what its slots paid for.
              payment.lines.flatMap((line) => lineText(line) ?? []).join(" · ");

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <Link
          to="/accounts/$accountId/billing"
          params={{ accountId }}
          className="text-[13px] font-semibold underline-offset-4 hover:underline"
        >
          {t("billing.plans.back")}
        </Link>
        <h1 className="font-display text-3xl font-semibold">{t("billing.payments.title")}</h1>
      </div>
      {payments.error && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(payments.error))}</AlertDescription>
        </Alert>
      )}
      <Table aria-busy={payments.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("billing.payments.date")}</TableHead>
            <TableHead>{t("billing.payments.what")}</TableHead>
            <TableHead>{t("billing.payments.amount")}</TableHead>
            <TableHead>{t("billing.payments.status")}</TableHead>
            <TableHead>{t("billing.payments.receipt")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.isPending && <TableLoadingRows columns={5} />}
          {payments.data?.length === 0 && (
            <TableEmpty colSpan={5} title={t("billing.payments.empty")} />
          )}
          {payments.data?.map((payment) => (
            <TableRow key={payment.id}>
              <TableRowHeader>{date(payment.settledAt ?? payment.createdAt)}</TableRowHeader>
              <TableCell>{what(payment)}</TableCell>
              <TableCell>
                <span className="flex flex-wrap items-center gap-2">
                  {payment.kind === "refund"
                    ? `−${money(payment.amount, payment.currency)}`
                    : money(payment.amount, payment.currency)}
                  <TestBadge simulated={payment.simulated} />
                </span>
              </TableCell>
              <TableCell>
                <Badge variant={TONE[payment.status]}>
                  {t(`billing.payments.status.${payment.status}`)}
                </Badge>
              </TableCell>
              <TableCell>
                <Link
                  to="/accounts/$accountId/billing/payments/$paymentId"
                  params={{ accountId, paymentId: payment.id }}
                  aria-label={`${t("billing.payments.view")} ${payment.receiptNumber ?? ""}`.trim()}
                  className="font-semibold underline-offset-4 hover:underline"
                >
                  {payment.receiptNumber ?? t("billing.payments.view")}
                </Link>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
