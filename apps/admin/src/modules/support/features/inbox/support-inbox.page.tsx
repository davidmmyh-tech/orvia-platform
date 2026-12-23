import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { errorText } from "@/lib/error-text";
import { supportListQuery } from "../../shared/support-queries";
import type { SupportFilter, SupportSummary } from "../../shared/support.service";
import { useLiveSupport } from "../../shared/use-live-support";
import { SupportNumbers } from "./support-numbers";

type Props = {
  filter: SupportFilter;
  onFilter: (filter: SupportFilter) => void;
  conversationLink: (conversation: SupportSummary, children: ReactNode) => ReactNode;
  hoursLink: ReactNode;
};

const FILTERS: ReadonlyArray<{ value: SupportFilter; label: string; empty: string }> = [
  { value: "unassigned", label: "Unassigned", empty: "Nobody is waiting for someone to take their conversation." },
  { value: "mine", label: "Mine", empty: "You have no open conversation. Take one from Unassigned." },
  { value: "waiting_on_merchant", label: "Waiting on the merchant", empty: "No conversation is waiting on a merchant." },
  { value: "closed", label: "Closed", empty: "No conversation has been closed yet." },
];
const COLUMNS = 5;
const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/**
 * The support inbox (support-chat.md): merchants' conversations by who they wait on, waiting ones
 * the oldest first. Kept current by the live connection. UI only.
 */
export function SupportInboxPage({ filter, onFilter, conversationLink, hoursLink }: Props) {
  useLiveSupport();
  const list = useInfiniteQuery(supportListQuery(filter));
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const shown = FILTERS.find((f) => f.value === filter)!;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-semibold">Support</h1>
          <p className="max-w-prose text-sm text-muted-foreground">Merchants ask from the dashboard's Help button. Take a conversation before you answer it; a note stays with staff.</p>
        </div>
        {hoursLink}
      </div>

      <SupportNumbers />

      <Tabs value={filter} onValueChange={(value) => onFilter(value as SupportFilter)}>
        <TabsList>
          {FILTERS.map((f) => (
            <TabsTrigger key={f.value} value={f.value}>
              {f.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {list.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The conversations could not be read. {errorText(list.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : list.isSuccess && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{shown.empty}</p>
      ) : (
        <Table aria-busy={list.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Merchant</TableHead>
              <TableHead>Workspace</TableHead>
              <TableHead>Last line</TableHead>
              <TableHead>{filter === "closed" ? "Closed" : "Waiting since"}</TableHead>
              <TableHead>With</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isPending ? (
              <TableLoadingRows columns={COLUMNS} />
            ) : (
              items.map((c) => (
                <TableRow key={c.id}>
                  <TableRowHeader>{conversationLink(c, c.userName)}</TableRowHeader>
                  <TableCell>{c.workspaceName ?? <span className="text-muted-foreground">Deleted</span>}</TableCell>
                  <TableCell className="max-w-80">
                    <span dir="auto" className="line-clamp-1">
                      {c.lastLine || <span className="text-muted-foreground">A picture</span>}
                    </span>
                  </TableCell>
                  <TableCell className="tabular-nums">{dateTimeFormat.format(new Date(c.statusSince))}</TableCell>
                  <TableCell>{c.staff ? c.staff.name : <Badge variant="warn">Not taken</Badge>}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}
      {list.hasNextPage && (
        <Button variant="outline" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          Load more
        </Button>
      )}
    </section>
  );
}
