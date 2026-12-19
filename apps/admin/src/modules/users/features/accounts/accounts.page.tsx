import { errorText } from "@/lib/error-text";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { customerAccountsQuery, customerOverviewQuery } from "../../shared/customers-queries";
import { SERIES_LABELS } from "../../shared/customer-labels";
import type { CustomerAccountSummary, CustomerOverview } from "../../shared/users.service";

type Props = {
  /** The search, kept in the address. */
  q: string;
  onSearch: (q: string) => void;
  /** A link to one account's page. */
  accountLink: (account: CustomerAccountSummary, children: ReactNode) => ReactNode;
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The numbers, then every account, newest first. Staff admins only (the route and the API check). */
export function AccountsPage({ q, onSearch, accountLink }: Props) {
  const [typed, setTyped] = useState(q);
  const overview = useQuery(customerOverviewQuery);
  const accounts = useInfiniteQuery(customerAccountsQuery(q));
  const items = accounts.data?.pages.flatMap((page) => page.items) ?? [];
  const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

  return (
    <section className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Customer accounts</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Read-only views of customer accounts. Suspend an account from its page.
        </p>
      </div>

      {overview.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(overview.error)}</AlertDescription>
        </Alert>
      )}
      {overview.data && <OverviewNumbers overview={overview.data} />}

      <form
        className="flex max-w-xl items-end gap-2"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch(typed.trim());
        }}
      >
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="accounts-q">Search</Label>
          <Input
            id="accounts-q"
            autoComplete="off"
            placeholder="Owner email, owner or workspace name"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
        <Button type="submit">Search</Button>
      </form>

      {accounts.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(accounts.error)}</AlertDescription>
        </Alert>
      )}

      {accounts.isSuccess && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {q ? `No accounts match "${q}".` : "No customer accounts yet."}
        </p>
      ) : (
        <Table aria-busy={accounts.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Workspaces</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Members</TableHead>
              <TableHead>Billing</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>State</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.isPending && <TableLoadingRows columns={6} />}
            {items.map((account) => (
              <TableRow key={account.id}>
                <TableRowHeader>
                  {accountLink(
                    account,
                    <span className="font-semibold">
                      {account.workspaceNames.join(", ") || "No workspace"}
                    </span>,
                  )}
                </TableRowHeader>
                <TableCell>
                  <span className="block">{account.ownerName}</span>
                  <bdi dir="ltr" className="block text-sm text-muted-foreground">
                    {account.ownerEmail}
                  </bdi>
                </TableCell>
                <TableCell className="tabular-nums">{account.memberCount}</TableCell>
                <TableCell>
                  <span className="block">
                    {countryNames.of(account.billingCountry) ?? account.billingCountry}
                  </span>
                  <span className="block text-sm text-muted-foreground">{account.currency}</span>
                </TableCell>
                <TableCell>{dateFormat.format(new Date(account.createdAt))}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {account.suspended && <Badge variant="bad">Suspended</Badge>}
                    {account.deletionScheduledFor && (
                      <Badge variant="warn">{`Deleting ${dateFormat.format(new Date(account.deletionScheduledFor))}`}</Badge>
                    )}
                    {!account.suspended && !account.deletionScheduledFor && (
                      <Badge variant="ok">Active</Badge>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {accounts.hasNextPage && (
        <Button
          variant="outline"
          loading={accounts.isFetchingNextPage}
          onClick={() => void accounts.fetchNextPage()}
        >
          Show more
        </Button>
      )}
    </section>
  );
}

/** Totals now, and each daily series as its 30-day total and today's value. */
function OverviewNumbers({ overview }: { overview: CustomerOverview }) {
  const byName = new Map(overview.series.map((series) => [series.name, series.values]));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Accounts" value={overview.accounts} hint={`${overview.members} people`} />
        <StatCard label="Suspended" value={overview.suspended} />
        <StatCard label="Deletions scheduled" value={overview.deletionsScheduled} />
        <StatCard
          label="Recovery requests waiting"
          value={overview.recoveryWaiting}
          hint={
            overview.recoveryOldestAt
              ? `Oldest since ${dateTimeFormat.format(new Date(overview.recoveryOldestAt))}`
              : undefined
          }
        />
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Last 30 days</TableHead>
            <TableHead className="text-end">Total</TableHead>
            <TableHead className="text-end">Today</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {Object.entries(SERIES_LABELS).map(([name, label]) => {
            const values = byName.get(name) ?? [];
            return (
              <TableRow key={name}>
                <TableRowHeader>{label}</TableRowHeader>
                <TableCell className="text-end tabular-nums">{sum(values)}</TableCell>
                <TableCell className="text-end tabular-nums">{values.at(-1) ?? 0}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p className="text-[13px] text-muted-foreground">
        {overview.purgeLastRunAt
          ? `The account purge last ran ${dateTimeFormat.format(new Date(overview.purgeLastRunAt))}.`
          : "The account purge has not run in the last 30 days."}
      </p>
    </div>
  );
}
