import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { inboxNumbersQuery } from "../../shared/sites-queries";

/**
 * Shoppers' messages and chats across every store (sites/messages.md): counts only; nothing a
 * shopper wrote or sent is read here. The numbers keep their room while they are read, and a
 * failure has its own way to try again.
 */
export function InboxNumbers() {
  const numbers = useQuery(inboxNumbersQuery);
  const data = numbers.data;
  const value = (n: number | undefined) => n ?? "—";
  const days = data ? `In the last ${String(data.days)} days` : "Recently";
  return (
    <section aria-labelledby="inbox-numbers-title" className="space-y-3">
      <h2 id="inbox-numbers-title" className="text-lg font-semibold">
        Messages and chats
      </h2>
      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The messages' numbers could not be read. {errorText(numbers.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Messages" value={value(data?.messages)} hint={days} />
        <StatCard label="Chats" value={value(data?.chats)} hint={days} />
        <StatCard label="Chats waiting for an answer" value={value(data?.unanswered)} hint="Now, past 5 minutes" />
        <StatCard label="Stores with chat on" value={value(data?.chatOn)} hint="Shown while the store is public" />
      </div>
    </section>
  );
}
