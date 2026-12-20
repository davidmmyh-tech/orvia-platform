import { ApiError } from "@orvistra/api-client";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { formatMoney } from "../../shared/catalog-rules";
import { LoadFailed } from "../../shared/load-failed";
import { formatCount, formatWhen } from "../../shared/order-rules";
import { useShoppers } from "./use-shoppers";

const COLUMNS = 5;
const PAGE_ROWS = 8;

/** The store's shoppers, from its orders (commerce/orders.md): the owner's and admins' alone. UI only; see useShoppers. */
export function ShoppersPage({ workspaceId, websiteLink }: { workspaceId: string; websiteLink?: (label: string) => ReactNode }) {
  const { t, locale } = useT();
  const list = useShoppers(workspaceId);
  const { shoppers, items } = list;
  const refused = shoppers.error instanceof ApiError && shoppers.error.status === 403;
  const money = (amount: number) => (list.currency ? formatMoney(amount, list.currency, list.minorUnits, locale) : formatCount(amount, locale));

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("orders.shoppers.title")}</h1>
        <p className="max-w-prose text-muted-foreground">{t("orders.shoppers.intro")}</p>
      </header>
      {refused ? (
        <Alert>
          <AlertDescription>{t("orders.shoppers.refused")}</AlertDescription>
        </Alert>
      ) : shoppers.isError ? (
        <LoadFailed error={shoppers.error} what={t("orders.shoppers.loadFailed")} retry={() => void shoppers.refetch()} websiteLink={websiteLink} />
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="shoppers-search">{t("orders.search")}</Label>
            <Input id="shoppers-search" className="w-64" value={list.typed} onChange={(event) => list.setTyped(event.target.value)} />
          </div>
          <Table aria-busy={shoppers.isFetching}>
            <TableHeader>
              <TableRow>
                <TableHead>{t("orders.shoppers.col.name")}</TableHead>
                <TableHead>{t("orders.shoppers.col.email")}</TableHead>
                <TableHead>{t("orders.shoppers.col.orders")}</TableHead>
                <TableHead>{t("orders.shoppers.col.total")}</TableHead>
                <TableHead>{t("orders.shoppers.col.last")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shoppers.isPending ? (
                <TableLoadingRows rows={PAGE_ROWS} columns={COLUMNS} />
              ) : items.length === 0 ? (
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
                  <TableEmpty colSpan={COLUMNS} title={t("orders.shoppers.empty")} />
                )
              ) : (
                items.map((shopper) => (
                  <TableRow key={shopper.phone}>
                    <TableRowHeader>
                      <span className="font-medium">{shopper.name}</span>
                      <span className="block text-[13px] text-muted-foreground" dir="ltr">
                        {shopper.phone}
                      </span>
                    </TableRowHeader>
                    <TableCell dir="ltr" className="text-start">
                      {shopper.email || "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatCount(shopper.orders, locale)}</TableCell>
                    <TableCell className="tabular-nums">{money(shopper.total)}</TableCell>
                    <TableCell>{formatWhen(shopper.lastAt, locale)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {shoppers.hasNextPage && (
            <div className="flex justify-center">
              <Button variant="outline" size="sm" loading={shoppers.isFetchingNextPage} onClick={() => void shoppers.fetchNextPage()}>
                {t("orders.more")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
