import { StatCard } from "@orvistra/ui/app/stat-card";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import { formatMoney } from "../../shared/catalog-rules";
import { LoadFailed } from "../../shared/load-failed";
import { OrderStatusBadge, PaymentBadge } from "../../shared/order-parts";
import { formatCount, formatWhen } from "../../shared/order-rules";
import type { OrderRow, OrderStatus } from "../../shared/orders.service";
import { TypeOrderDialog } from "./type-order.dialog";
import { useOrders } from "./use-orders";

const STATUSES = ["all", "received", "approved", "shipped", "delivered", "cancelled", "declined", "refused_at_delivery", "returned"] as const satisfies ReadonlyArray<OrderStatus | "all">;
const COLUMNS = 6;
const PAGE_ROWS = 8;

/**
 * A store's orders (commerce/orders.md): what waits on the merchant, then the orders, the newest
 * first, narrowed by status or found by words. The links come from the route. UI only; see useOrders.
 */
export function OrdersPage({
  workspaceId,
  orderLink,
  websiteLink,
  onTyped,
}: {
  workspaceId: string;
  orderLink: (orderId: string, label: string) => ReactNode;
  websiteLink?: (label: string) => ReactNode;
  /** Opens the order just typed in. */
  onTyped: (orderId: string) => void;
}) {
  const { t, locale } = useT();
  const list = useOrders(workspaceId);
  const [typing, setTyping] = useState(false);
  const { orders, counts, items } = list;
  const none = orders.isSuccess && items.length === 0;

  // A store with no address yet has no orders: said once, in the page's place.
  if (orders.isError && !orders.data) return <LoadFailed error={orders.error} what={t("orders.loadFailed")} retry={() => void orders.refetch()} websiteLink={websiteLink} />;

  const waiting = (key: "received" | "approved" | "shipped") => (counts.data ? formatCount(counts.data[key], locale) : "—");
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold">{t("orders.title")}</h1>
          <p className="max-w-prose text-muted-foreground">{t("orders.intro")}</p>
        </div>
        <Button size="sm" onClick={() => setTyping(true)}>
          {t("orders.type.open")}
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t("orders.waiting.received")}
          value={waiting("received")}
          hint={counts.data?.oldestReceivedAt ? t("orders.waiting.since", { time: formatWhen(counts.data.oldestReceivedAt, locale) }) : counts.data ? t("orders.waiting.none") : null}
        />
        <StatCard label={t("orders.waiting.approved")} value={waiting("approved")} />
        <StatCard label={t("orders.waiting.shipped")} value={waiting("shipped")} />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="orders-search">{t("orders.search")}</Label>
          <Input id="orders-search" className="w-64" placeholder={t("orders.search.hint")} value={list.typed} onChange={(event) => list.setTyped(event.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="orders-status">{t("orders.filter.label")}</Label>
          <Select value={list.status} onValueChange={(value) => list.setStatus(value as (typeof STATUSES)[number])}>
            <SelectTrigger id="orders-status" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {t(status === "all" ? "orders.filter.all" : `orders.status.${status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {orders.isError ? (
        <LoadFailed error={orders.error} what={t("orders.loadFailed")} retry={() => void orders.refetch()} />
      ) : (
        <Table aria-busy={orders.isFetching}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("orders.col.reference")}</TableHead>
              <TableHead>{t("orders.col.shopper")}</TableHead>
              <TableHead>{t("orders.col.pieces")}</TableHead>
              <TableHead>{t("orders.col.total")}</TableHead>
              <TableHead>{t("orders.col.status")}</TableHead>
              <TableHead>{t("orders.col.payment")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.isPending ? (
              <TableLoadingRows rows={PAGE_ROWS} columns={COLUMNS} />
            ) : none ? (
              list.narrowed ? (
                <TableEmpty
                  colSpan={COLUMNS}
                  title={t("orders.empty.filtered")}
                  action={
                    <Button variant="outline" size="sm" onClick={list.clear}>
                      {t("orders.empty.clear")}
                    </Button>
                  }
                />
              ) : (
                <TableEmpty colSpan={COLUMNS} title={t("orders.empty")} />
              )
            ) : (
              items.map((order) => <OrderRowView key={order.id} order={order} link={orderLink} />)
            )}
          </TableBody>
        </Table>
      )}

      {orders.hasNextPage && (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" loading={orders.isFetchingNextPage} onClick={() => void orders.fetchNextPage()}>
            {t("orders.more")}
          </Button>
        </div>
      )}

      <TypeOrderDialog workspaceId={workspaceId} open={typing} onOpenChange={setTyping} onTyped={onTyped} />
    </div>
  );
}

function OrderRowView({ order, link }: { order: OrderRow; link: (orderId: string, label: string) => ReactNode }) {
  const { t, locale } = useT();
  return (
    <TableRow>
      <TableRowHeader>
        <div className="space-y-0.5">
          <span className="flex flex-wrap items-center gap-2 font-medium" dir="ltr">
            {link(order.id, order.reference)}
          </span>
          <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            {formatWhen(order.placedAt, locale)}
            {order.channel !== "website" && <Badge variant="outline">{t(`orders.source.${order.channel}`)}</Badge>}
          </span>
        </div>
      </TableRowHeader>
      <TableCell>
        <div className="space-y-0.5">
          <span>{order.shopperName}</span>
          <span className="block text-[13px] text-muted-foreground" dir="ltr">
            {order.shopperPhone}
          </span>
        </div>
      </TableCell>
      <TableCell className="tabular-nums">{formatCount(order.pieces, locale)}</TableCell>
      <TableCell className="tabular-nums">{formatMoney(order.total, order.currency, order.minorUnits, locale)}</TableCell>
      <TableCell>
        <OrderStatusBadge status={order.status} />
      </TableCell>
      <TableCell>
        <PaymentBadge status={order.paymentStatus} />
      </TableCell>
    </TableRow>
  );
}
