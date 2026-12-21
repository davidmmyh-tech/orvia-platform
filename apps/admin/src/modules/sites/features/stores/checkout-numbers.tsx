import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { checkoutNumbersQuery } from "../../shared/sites-queries";

/**
 * Carts and orders across every store (commerce/checkout.md): counts only, no order is read here.
 * The numbers keep their room while they are read (a dash stands in for each), and a failure has
 * its own way to try again.
 */
export function CheckoutNumbers() {
  const numbers = useQuery(checkoutNumbersQuery);
  const data = numbers.data;
  const value = (n: number | undefined) => n ?? "—";
  return (
    <section aria-labelledby="checkout-numbers-title" className="space-y-3">
      <h2 id="checkout-numbers-title" className="text-lg font-semibold">
        Orders
      </h2>
      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The order numbers could not be read. {errorText(numbers.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Stores taking orders" value={value(data?.storesTakingOrders)} hint="With at least one way to ship" />
        <StatCard label="Carts in use" value={value(data?.carts)} />
        <StatCard label="Orders, last 7 days" value={value(data?.ordersLast7Days)} hint={data ? `${String(data.chatOrdersLast7Days)} through chat, ${String(data.linkOrdersLast7Days)} from tracked links` : undefined} />
        <StatCard label="Campaigns with a cost" value={value(data?.campaignsWithCost)} hint="Typed by store owners for their revenue report" />
      </div>
    </section>
  );
}
