import { ApiError } from "@orvistra/api-client";
import { Badge } from "@orvistra/ui/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { HomeFailed, HomeLink, HomeLoading, HomeSection } from "@/lib/home/home-parts";
import { useT } from "@/lib/i18n";
import { formatMoney } from "../../shared/catalog-rules";
import { Compared } from "../../shared/numbers";
import { formatCount } from "../../shared/order-rules";
import { orderCountsQuery, salesQuery } from "../../shared/orders-queries";

/** The home's week: the sales page's own read for the last 7 days, beside the 7 before. */
const WEEK = { period: "7d" } as const;

/**
 * On a workspace's home (workspace-home.md): the store's last 7 days beside the 7 before, from the
 * sales page's own answer, and what needs doing (new orders, stock out or low). A member's money
 * is null in the answer, and its cards are left out. `status` is the store's state, drawn by the
 * site module, which also says when the store is not set up: the numbers then show nothing. UI only.
 */
export function StoreWeek({ workspaceId, status }: { workspaceId: string; status?: ReactNode }) {
  const { t, locale } = useT();
  const sales = useQuery(salesQuery(workspaceId, WEEK));
  const counts = useQuery(orderCountsQuery(workspaceId));
  const count = (value: number) => formatCount(value, locale);

  const nudges: ReactNode[] = [];
  const waiting = counts.data?.received ?? 0;
  if (waiting > 0)
    nudges.push(
      <Nudge key="waiting" to="/w/$workspaceId/orders" workspaceId={workspaceId} tone="warn">
        {waiting === 1 ? t("home.store.waiting.one") : t("home.store.waiting", { count: count(waiting) })}
      </Nudge>,
    );
  if (sales.data && sales.data.stock.outOfStock > 0)
    nudges.push(
      <Nudge key="out" to="/w/$workspaceId/products" workspaceId={workspaceId} tone="bad">
        {t("home.store.outOfStock", { count: count(sales.data.stock.outOfStock) })}
      </Nudge>,
    );
  if (sales.data && sales.data.stock.low > 0)
    nudges.push(
      <Nudge key="low" to="/w/$workspaceId/products" workspaceId={workspaceId} tone="warn">
        {t("home.store.low", { count: count(sales.data.stock.low) })}
      </Nudge>,
    );

  return (
    <HomeSection
      title={t("home.store.title")}
      action={
        <HomeLink to="/w/$workspaceId/sales" params={{ workspaceId }}>
          {t("home.store.see")}
        </HomeLink>
      }
    >
      {(status || nudges.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {status}
          {nudges.length > 0 && <div className="flex flex-wrap items-center gap-2 sm:ms-auto">{nudges}</div>}
        </div>
      )}
      {sales.isPending ? (
        <HomeLoading label={t("home.store.loading")} className="min-h-36" />
      ) : sales.isError ? (
        sales.error instanceof ApiError && sales.error.errorCode === "store_not_set_up" ? null : (
          <HomeFailed what={t("home.store.failed")} error={sales.error} retry={() => void sales.refetch()} />
        )
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {sales.data.money && <Compared label={t("orders.sales.received")} now={sales.data.money.received.now} before={sales.data.money.received.before} format={(amount) => formatMoney(amount, sales.data.currency, sales.data.minorUnits, locale)} />}
            <Compared label={t("orders.sales.orderCount")} now={sales.data.orders.count.now} before={sales.data.orders.count.before} format={count} />
            <Compared label={t("orders.sales.visitCount")} now={sales.data.visits.visits.now} before={sales.data.visits.visits.before} format={count} />
            {sales.data.money && <Compared label={t("orders.sales.average")} now={sales.data.money.averageOrder.now} before={sales.data.money.averageOrder.before} format={(amount) => formatMoney(amount, sales.data.currency, sales.data.minorUnits, locale)} />}
          </div>
          {sales.data.orders.count.now === 0 && sales.data.visits.visits.now === 0 && <p className="text-sm text-muted-foreground">{t("home.store.quiet")}</p>}
        </>
      )}
    </HomeSection>
  );
}

/** Something in the store that needs doing, as a pill that leads to where it is done. */
function Nudge({ to, workspaceId, tone, children }: { to: string; workspaceId: string; tone: "warn" | "bad"; children: ReactNode }) {
  return (
    <Link to={to as never} params={{ workspaceId } as never} className="rounded-full outline-none focus-visible:outline-2 focus-visible:outline-primary">
      <Badge variant={tone} className="min-h-9 px-3">
        {children}
      </Badge>
    </Link>
  );
}
