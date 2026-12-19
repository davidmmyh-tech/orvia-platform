import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { draftNumbersQuery } from "../../shared/sites-queries";

/**
 * The Store manager across every store (commerce/store-manager.md): how many runs made a draft
 * and how many did not in the last 30 days, and what is running or waiting for a person now.
 * Counts only; no draft is read here. The numbers keep their room while they are read, and a
 * failure has its own way to try again.
 */
export function DraftNumbers() {
  const numbers = useQuery(draftNumbersQuery);
  const data = numbers.data;
  const value = (n: number | undefined) => n ?? "—";
  return (
    <section aria-labelledby="draft-numbers-title" className="space-y-3">
      <h2 id="draft-numbers-title" className="text-lg font-semibold">
        Store manager
      </h2>
      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The Store manager's numbers could not be read. {errorText(numbers.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Drafts made" value={value(data?.made)} hint="Runs in the last 30 days" />
        <StatCard label="Runs that made none" value={value(data?.failed)} hint="In the last 30 days" />
        <StatCard label="Running now" value={value(data?.running)} />
        <StatCard label="Waiting for an answer" value={value(data?.waiting)} hint="Drafts a person has not approved or discarded" />
      </div>
    </section>
  );
}
