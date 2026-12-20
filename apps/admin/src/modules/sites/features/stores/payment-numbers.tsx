import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { paymentNumbersQuery } from "../../shared/sites-queries";

/**
 * Paying online across every store (commerce/online-payment.md): counts only, no key and no order
 * is read here. Stopped gateways and messages that did not match are what to look into. The
 * numbers keep their room while they are read, and a failure has its own way to try again.
 */
export function PaymentNumbers() {
  const numbers = useQuery(paymentNumbersQuery);
  const data = numbers.data;
  const value = (n: number | undefined) => n ?? "—";
  return (
    <section aria-labelledby="payment-numbers-title" className="space-y-3">
      <h2 id="payment-numbers-title" className="text-lg font-semibold">
        Online payment
      </h2>
      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The payment numbers could not be read. {errorText(numbers.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Stores with a gateway" value={value(data?.storesConnected)} hint={data ? `${String(data.storesStopped)} stopped: keys refused` : undefined} />
        <StatCard label="Waiting for payment" value={value(data?.awaiting)} hint="Orders holding stock now" />
        <StatCard label="Paid, last 7 days" value={value(data?.paidLast7Days)} hint={data ? `${String(data.endedUnpaidLast7Days)} ended unpaid` : undefined} />
        <StatCard label="Messages that did not match" value={value(data?.mismatchesLast7Days)} hint="Last 7 days: nothing was marked" />
      </div>
    </section>
  );
}
