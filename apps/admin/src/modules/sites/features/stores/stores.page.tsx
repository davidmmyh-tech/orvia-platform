import { errorText } from "@/lib/error-text";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { storeNumbersQuery, storesQuery } from "../../shared/sites-queries";
import type { AdminStore, StoreListFilter, StoreNumbers } from "../../shared/sites.service";
import { DOMAIN_LABELS, STATE_LABELS, STATE_TONE } from "../../shared/store-labels";
import { CatalogNumbers } from "./catalog-numbers";
import { CheckoutNumbers } from "./checkout-numbers";
import { PaymentNumbers } from "./payment-numbers";
import { DomainNumbers } from "./domain-numbers";
import { DraftNumbers } from "./draft-numbers";
import { InboxNumbers } from "./inbox-numbers";
import { PageNumbers } from "./page-numbers";

type Props = {
  filter: StoreListFilter;
  q: string;
  onFilter: (filter: StoreListFilter) => void;
  onSearch: (q: string) => void;
  /** Back to every store: no filter and no search. */
  onClear: () => void;
  /** The way to the store's account, and to the reports. */
  accountLink: (store: AdminStore, children: ReactNode) => ReactNode;
  reportsLink: (children: ReactNode) => ReactNode;
  /** What staff can do to a store: its own feature, given by the route. */
  actions: (store: AdminStore) => ReactNode;
};

const FILTER_LABELS = { all: "All stores", published: "Published", suspended: "Suspended", reported: "With open reports" } as const satisfies Record<StoreListFilter, string>;
const FILTERS = Object.keys(FILTER_LABELS) as StoreListFilter[];
const COLUMNS = 6;
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

/**
 * Every store that has an address, the last changed first, with the numbers above
 * (sites/abuse-controls.md): a store just published is at the top, where staff look. Staff admins
 * only (the route and the API check). UI only.
 */
export function StoresPage({ filter, q, onFilter, onSearch, onClear, accountLink, reportsLink, actions }: Props) {
  const numbers = useQuery(storeNumbersQuery);
  const stores = useInfiniteQuery(storesQuery(filter, q));
  const [typed, setTyped] = useState(q);
  const items = stores.data?.pages.flatMap((page) => page.items) ?? [];
  const narrowed = filter !== "all" || q !== "";

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Stores</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          A store is public the moment its owner publishes it, with no review. Look at what is new, suspend a store that breaks the rules, and take back an address that imitates someone else's name.
        </p>
      </div>

      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The numbers could not be read. {errorText(numbers.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <Numbers numbers={numbers.data} reportsLink={reportsLink} />
      <CatalogNumbers />
      <CheckoutNumbers />
      <PaymentNumbers />
      <DraftNumbers />
      <PageNumbers />
      <InboxNumbers />
      <DomainNumbers />

      <div className="flex flex-wrap items-end gap-4">
        <div className="w-56 space-y-1.5">
          <Label htmlFor="stores-filter">Show</Label>
          <Select value={filter} onValueChange={(value) => onFilter(value as StoreListFilter)}>
            <SelectTrigger id="stores-filter" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTERS.map((value) => (
                <SelectItem key={value} value={value}>
                  {FILTER_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <form
          className="flex max-w-md flex-1 items-end gap-2"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            onSearch(typed.trim());
          }}
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="stores-q">Search</Label>
            <Input id="stores-q" dir="ltr" autoComplete="off" placeholder="Part of an address or a domain" value={typed} onChange={(event) => setTyped(event.target.value)} />
          </div>
          <Button type="submit">Search</Button>
        </form>
      </div>

      {stores.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The stores could not be read. {errorText(stores.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void stores.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {stores.isSuccess && items.length === 0 ? (
        narrowed ? (
          <p className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span>No store matches.</span>
            <Button variant="outline" size="sm" onClick={onClear}>
              Show all stores
            </Button>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No store has an address yet. A store appears here once its owner sets it up in the dashboard.</p>
        )
      ) : (
        !stores.isError && (
          <Table aria-busy={stores.isPending || undefined}>
            <TableHeader>
              <TableRow>
                <TableHead>Store</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Published</TableHead>
                <TableHead>Open reports</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stores.isPending && <TableLoadingRows columns={COLUMNS} />}
              {items.map((store) => (
                <TableRow key={store.id}>
                  <TableRowHeader>
                    {store.url ? (
                      <a href={store.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline-offset-4 hover:underline">
                        <bdi dir="ltr">{store.slug}</bdi>
                      </a>
                    ) : (
                      <bdi dir="ltr" className="font-semibold">
                        {store.slug}
                      </bdi>
                    )}
                    <span className="block text-sm text-muted-foreground">{store.workspaceName}</span>
                    {store.ownDomain && (
                      <span className="block text-sm text-muted-foreground">
                        <bdi dir="ltr">{store.ownDomain.hostname}</bdi> ({DOMAIN_LABELS[store.ownDomain.status].toLowerCase()})
                      </span>
                    )}
                  </TableRowHeader>
                  <TableCell>{accountLink(store, <bdi dir="ltr">{store.ownerEmail || "No owner"}</bdi>)}</TableCell>
                  <TableCell>
                    <Badge variant={STATE_TONE[store.state]}>{STATE_LABELS[store.state]}</Badge>
                  </TableCell>
                  <TableCell>{store.publishedAt ? dateFormat.format(new Date(store.publishedAt)) : <span className="text-muted-foreground">Never</span>}</TableCell>
                  <TableCell className="tabular-nums">{store.openReports}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-2">{actions(store)}</div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      )}

      {stores.hasNextPage && (
        <Button variant="outline" loading={stores.isFetchingNextPage} onClick={() => void stores.fetchNextPage()}>
          Show more
        </Button>
      )}
    </section>
  );
}

/** The numbers keep their room while they are read: a dash stands in for each. */
function Numbers({ numbers, reportsLink }: { numbers: StoreNumbers | undefined; reportsLink: Props["reportsLink"] }) {
  const value = (n: number | undefined) => n ?? "—";
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <StatCard label="Stores set up" value={value(numbers?.setUp)} hint={numbers ? `${String(numbers.setUpLast7Days)} in the last 7 days` : undefined} />
      <StatCard label="Published" value={value(numbers?.published)} hint={numbers ? `${String(numbers.publishedLast7Days)} in the last 7 days` : undefined} />
      <StatCard label="Suspended" value={value(numbers?.suspended)} hint={numbers ? `${String(numbers.blockedAddresses)} addresses taken back` : undefined} />
      <StatCard label="Open reports" value={value(numbers?.openReports)} hint={reportsLink("Read the reports")} />
      {/* The fill action (sites/fill.md): runs that wrote a site's texts, and those that wrote nothing. */}
      <StatCard label="Sites drafted, 30 days" value={value(numbers?.fillsUsed)} hint={numbers ? `${String(numbers.fillsFailed)} failed, ${String(numbers.fillsRunning)} running now` : undefined} />
    </div>
  );
}
