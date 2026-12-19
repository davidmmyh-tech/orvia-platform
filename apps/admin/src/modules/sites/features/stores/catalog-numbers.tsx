import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { catalogNumbersQuery } from "../../shared/sites-queries";

/**
 * The catalog across every store (commerce/catalog.md): counts only, no product is read here.
 * The numbers keep their room while they are read (a dash stands in for each), and a failure has
 * its own way to try again.
 */
export function CatalogNumbers() {
  const numbers = useQuery(catalogNumbersQuery);
  const data = numbers.data;
  const value = (n: number | undefined) => n ?? "—";
  return (
    <section aria-labelledby="catalog-numbers-title" className="space-y-3">
      <h2 id="catalog-numbers-title" className="text-lg font-semibold">
        Products
      </h2>
      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The product numbers could not be read. {errorText(numbers.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Stores with products" value={value(data?.storesWithProducts)} />
        <StatCard label="Products" value={value(data?.products)} hint={data ? `${String(data.addedLast7Days)} added in the last 7 days, ${String(data.archived)} archived` : undefined} />
        <StatCard label="Products on a store" value={value(data?.published)} />
        <StatCard label="Variants" value={value(data?.variants)} hint={data ? `${String(data.outOfStock)} on a store with none left` : undefined} />
      </div>
    </section>
  );
}
