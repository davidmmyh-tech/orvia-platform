import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { formatMoney, localText } from "../../shared/catalog-rules";
import type { Discount, Discounts, DiscountState } from "../../shared/discounts.service";
import { LoadFailed } from "../../shared/load-failed";
import { formatCount, formatWhen } from "../../shared/order-rules";
import { DiscountDialog } from "./discount.dialog";
import { useDiscounts } from "./use-discounts";

const COLUMNS = 6;
const PAGE_ROWS = 4;
/** Running (ok), waiting to start (info), used up (warn), over (off). */
const STATE_TONE = { active: "ok", scheduled: "info", used_up: "warn", ended: "off" } as const satisfies Record<DiscountState, string>;

/** A store's discounts (commerce/discounts.md): anyone in the workspace manages them. UI only; see useDiscounts. */
export function DiscountsPage({ workspaceId, websiteLink }: { workspaceId: string; websiteLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  const { list, open, setOpen, end } = useDiscounts(workspaceId);
  const data = list.data;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold">{t("discounts.title")}</h1>
          <p className="max-w-prose text-muted-foreground">{t("discounts.intro")}</p>
        </div>
        {data && (
          <Button disabled={!data.canAdd} onClick={() => setOpen({})}>
            {t("discounts.add")}
          </Button>
        )}
      </header>
      {data && !data.canAdd && (
        <Alert>
          <AlertDescription>{t("discounts.full")}</AlertDescription>
        </Alert>
      )}
      {list.isError ? (
        <LoadFailed error={list.error} what={t("discounts.loadFailed")} retry={() => void list.refetch()} websiteLink={websiteLink} />
      ) : (
        <>
          {end.isError && (
            <Alert variant="destructive">
              <AlertDescription>{t("discounts.endFailed")}</AlertDescription>
            </Alert>
          )}
          <Table aria-busy={list.isFetching}>
            <TableHeader>
              <TableRow>
                <TableHead>{t("discounts.col.discount")}</TableHead>
                <TableHead>{t("discounts.col.value")}</TableHead>
                <TableHead>{t("discounts.col.when")}</TableHead>
                <TableHead>{t("discounts.col.uses")}</TableHead>
                <TableHead>{t("discounts.col.state")}</TableHead>
                <TableHead>
                  <span className="sr-only">{t("discounts.col.actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.isPending ? (
                <TableLoadingRows rows={PAGE_ROWS} columns={COLUMNS} />
              ) : list.data.items.length === 0 ? (
                <TableEmpty
                  colSpan={COLUMNS}
                  title={t("discounts.empty")}
                  action={
                    <Button variant="outline" size="sm" onClick={() => setOpen({})}>
                      {t("discounts.add")}
                    </Button>
                  }
                />
              ) : (
                list.data.items.map((discount) => <DiscountRow key={discount.id} discount={discount} data={list.data} onEdit={() => setOpen({ discount })} onEnd={() => end.mutate(discount.id)} ending={end.isPending && end.variables === discount.id} />)
              )}
            </TableBody>
          </Table>
        </>
      )}
      {data && <DiscountDialog workspaceId={workspaceId} data={data} discount={open?.discount} open={open !== null} onOpenChange={(next) => !next && setOpen(null)} />}
    </div>
  );
}

function DiscountRow({ discount, data, onEdit, onEnd, ending }: { discount: Discount; data: Discounts; onEdit: () => void; onEnd: () => void; ending: boolean }) {
  const { t, locale } = useT();
  const money = (amount: number) => (data.currency ? formatMoney(amount, data.currency, data.minorUnits, locale) : formatCount(amount, locale));
  const value = discount.valueKind === "percent" ? t("discounts.value.percent", { value: formatCount(discount.value, locale) }) : money(discount.value);
  const on = discount.target === "order" ? t("discounts.on.order") : t("discounts.on.products", { count: discount.products.length });
  const over = discount.state === "ended";
  return (
    <TableRow>
      <TableRowHeader>
        <span className="font-medium" dir={discount.code ? "ltr" : undefined}>
          {discount.code ?? localText(discount.name, locale)}
        </span>
        <span className="block text-[13px] text-muted-foreground">{t(`discounts.kind.${discount.kind}`)}</span>
      </TableRowHeader>
      <TableCell>
        <span className="tabular-nums">{value}</span>
        <span className="block text-[13px] text-muted-foreground">
          {on}
          {discount.minimumSubtotal !== null && ` · ${t("discounts.minimumOf", { amount: money(discount.minimumSubtotal) })}`}
        </span>
      </TableCell>
      <TableCell className="text-sm">
        {t("discounts.from", { when: formatWhen(discount.startsAt, locale) })}
        <span className="block text-muted-foreground">{discount.endedAt ? t("discounts.endedOn", { when: formatWhen(discount.endedAt, locale) }) : discount.endsAt ? t("discounts.until", { when: formatWhen(discount.endsAt, locale) }) : t("discounts.noEnd")}</span>
      </TableCell>
      <TableCell className="tabular-nums">{discount.usageLimit === null ? formatCount(discount.used, locale) : t("discounts.usesOf", { used: formatCount(discount.used, locale), limit: formatCount(discount.usageLimit, locale) })}</TableCell>
      <TableCell>
        <Badge variant={STATE_TONE[discount.state]}>{t(`discounts.state.${discount.state}`)}</Badge>
      </TableCell>
      <TableCell>
        {!over && (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="sm" onClick={onEdit} aria-label={t("discounts.editNamed", { name: discount.code ?? localText(discount.name, locale) })}>
              {t("discounts.edit")}
            </Button>
            <Button variant="ghost" size="sm" loading={ending} onClick={onEnd} aria-label={t("discounts.endNamed", { name: discount.code ?? localText(discount.name, locale) })}>
              {t("discounts.end")}
            </Button>
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}
