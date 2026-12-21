/** The admin's stores pages: every store, visitors' reports (sites/abuse-controls.md) and shoppers' requests about their data (commerce/shopper-accounts.md). Admins only. */
import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { ModerateStoreDialog } from "./features/moderate-store/moderate-store.dialog";
import { StoreDomainDialog } from "./features/store-domain/store-domain.dialog";
import { ShopperRequestDialog } from "./features/shopper-request/shopper-request.dialog";
import { StoreReportsPage } from "./features/store-reports/store-reports.page";
import { StoresPage } from "./features/stores/stores.page";
import type { StoreListFilter, StoreReportStatus } from "./shared/sites.service";

const linkClassName = "underline-offset-4 hover:underline";
const FILTERS: readonly StoreListFilter[] = ["all", "published", "suspended", "reported"];
/** Staff admins only: editors go to the CMS. The API checks again. */
const adminOnly = ({ context }: { context: { staff: { role: string } } }) => {
  if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
};

function StoresRoute() {
  const { filter, q } = storesRoute.useSearch();
  const navigate = useNavigate();
  const go = (next: { filter?: StoreListFilter; q?: string }) => void navigate({ to: "/stores", search: { filter: next.filter === "all" ? undefined : next.filter, q: next.q || undefined } });
  return (
    <StoresPage
      // A new search starts the typed text again.
      key={q ?? ""}
      filter={filter ?? "all"}
      q={q ?? ""}
      onFilter={(next) => go({ filter: next, q })}
      onSearch={(next) => go({ filter, q: next })}
      onClear={() => go({})}
      accountLink={(store, children) => (
        <Link to="/accounts/$accountId" params={{ accountId: store.accountId }} className={linkClassName}>
          {children}
        </Link>
      )}
      reportsLink={(children) => (
        <Link to="/store-reports" search={{ status: undefined }} className={linkClassName}>
          {children}
        </Link>
      )}
      actions={(store) => (
        <>
          <ModerateStoreDialog storeId={store.id} slug={store.slug} action={store.suspendedAt ? "restore" : "suspend"} />
          <ModerateStoreDialog storeId={store.id} slug={store.slug} action="take-back" />
          <ShopperRequestDialog storeId={store.id} slug={store.slug} />
          <StoreDomainDialog storeId={store.id} slug={store.slug} />
        </>
      )}
    />
  );
}

const storesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/stores",
  validateSearch: (search: Record<string, unknown>): { filter?: StoreListFilter; q?: string } => ({
    filter: FILTERS.includes(search.filter as StoreListFilter) && search.filter !== "all" ? (search.filter as StoreListFilter) : undefined,
    q: typeof search.q === "string" && search.q ? search.q : undefined,
  }),
  beforeLoad: adminOnly,
  component: StoresRoute,
});

function StoreReportsRoute() {
  const { status } = storeReportsRoute.useSearch();
  const navigate = useNavigate();
  return (
    <StoreReportsPage
      status={status ?? "open"}
      onStatus={(next) => void navigate({ to: "/store-reports", search: { status: next === "open" ? undefined : next } })}
      storeLink={(report, children) => (
        <Link to="/stores" search={{ filter: undefined, q: report.storeSlug ?? undefined }} className={linkClassName}>
          {children}
        </Link>
      )}
      storeActions={(report) => <ModerateStoreDialog storeId={report.storeId} slug={report.storeSlug ?? ""} action="suspend" />}
    />
  );
}

const storeReportsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/store-reports",
  validateSearch: (search: Record<string, unknown>): { status?: StoreReportStatus } => ({ status: search.status === "closed" ? "closed" : undefined }),
  beforeLoad: adminOnly,
  component: StoreReportsRoute,
});

export const sitesRoutes = [storesRoute, storeReportsRoute] as const;
