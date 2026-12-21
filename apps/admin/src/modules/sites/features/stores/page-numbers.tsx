import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { pageNumbersQuery } from "../../shared/sites-queries";

/**
 * Custom pages across every store (sites/custom-pages.md): how many are kept and public, and the
 * Web designer's runs of the last 30 days. Counts only; no page is read here. The numbers keep
 * their room while they are read, and a failure has its own way to try again.
 */
export function PageNumbers() {
  const numbers = useQuery(pageNumbersQuery);
  const data = numbers.data;
  const value = (n: number | undefined) => n ?? "—";
  return (
    <section aria-labelledby="page-numbers-title" className="space-y-3">
      <h2 id="page-numbers-title" className="text-lg font-semibold">
        Custom pages
      </h2>
      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The custom pages' numbers could not be read. {errorText(numbers.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pages" value={value(data?.pages)} hint={data ? `${String(data.published)} public` : "Across every store"} />
        <StatCard label="Written by the Web designer" value={value(data?.written)} hint="Runs in the last 30 days" />
        <StatCard label="Runs that wrote none" value={value(data?.failed)} hint="In the last 30 days" />
        <StatCard label="Being written" value={value(data?.running)} />
      </div>
    </section>
  );
}
