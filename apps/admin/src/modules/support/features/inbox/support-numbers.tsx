import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { supportNumbersQuery } from "../../shared/support-queries";

const sinceFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/** The support inbox's numbers (support-chat.md, Monitoring): what waits on whom, the oldest wait, how soon staff first answer. Counts only. */
export function SupportNumbers() {
  const numbers = useQuery(supportNumbersQuery);
  const data = numbers.data;
  const value = (n: number | null | undefined, unit = "") => (n === undefined ? "—" : n === null ? "None yet" : `${String(n)}${unit}`);
  return (
    <section aria-label="Support numbers" className="space-y-3">
      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The support numbers could not be read. {errorText(numbers.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Waiting on support" value={value(data?.waitingOnStaff)} hint={data ? `${String(data.unassigned)} not taken yet` : "Now"} />
        <StatCard label="Waiting on the merchant" value={value(data?.waitingOnMerchant)} hint="Closed after 7 days with no reply" />
        <StatCard label="Oldest wait" value={data ? (data.oldestWaitingSince ? sinceFormat.format(new Date(data.oldestWaitingSince)) : "No one waiting") : "—"} hint="Waiting on support since" />
        <StatCard label="First reply" value={value(data?.medianFirstReplyMinutes, " min")} hint="Median, conversations of the last 7 days" />
      </div>
    </section>
  );
}
