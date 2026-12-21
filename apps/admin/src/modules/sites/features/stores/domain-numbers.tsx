import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { domainNumbersQuery } from "../../shared/sites-queries";

/**
 * Stores at their merchants' own domains (sites/own-domains.md). A hostname that could not be
 * taken off the routing service costs money until a person removes it there. The numbers keep
 * their room while they are read, and a failure has its own way to try again.
 */
export function DomainNumbers() {
  const numbers = useQuery(domainNumbersQuery);
  const data = numbers.data;
  const value = (n: number | undefined) => n ?? "—";
  return (
    <section aria-labelledby="domain-numbers-title" className="space-y-3">
      <h2 id="domain-numbers-title" className="text-lg font-semibold">
        Own domains
      </h2>
      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The domains' numbers could not be read. {errorText(numbers.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Live domains" value={value(data?.live)} hint={data && !data.offered ? "This server has no routing service set" : "Stores open at their own domain"} />
        <StatCard label="On their way" value={data ? data.connecting + data.unproved : "—"} hint={data ? `${String(data.unproved)} not proved yet` : undefined} />
        <StatCard label="Stopped domains" value={value(data?.stopped)} hint="Not connected in time, or refused" />
        <StatCard label="Could not be removed" value={value(data?.removalsStuck)} hint={data ? `${String(data.removalsWaiting)} more waiting. Remove these at the routing service: each costs money` : undefined} />
      </div>
    </section>
  );
}
