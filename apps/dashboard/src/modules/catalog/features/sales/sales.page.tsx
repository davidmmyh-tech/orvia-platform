import { DatePicker } from "@orvistra/ui/app/date-picker";
import { PageLoader } from "@orvistra/ui/app/loader";
import { SeriesChart } from "@orvistra/ui/app/series-chart";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { formatMoney, localText } from "../../shared/catalog-rules";
import { LoadFailed } from "../../shared/load-failed";
import { formatCount, formatDay, formatShare } from "../../shared/order-rules";
import type { OrderStatus, Sales, SalesPeriod } from "../../shared/orders.service";
import { changeOf } from "./sales-view";
import { useSales } from "./use-sales";

const PERIODS = ["today", "7d", "30d", "month", "range"] as const satisfies readonly SalesPeriod[];
/** 3 January 2027 is a Sunday: the weekday names are read from the days after it. */
const A_SUNDAY = Date.UTC(2027, 0, 3);
const TOP = 5;

/**
 * A store's numbers for a period, each beside the period before (commerce/sales.md). Every number
 * is the API's; a member's money numbers are null and their cards are left out. UI only; see useSales.
 */
export function SalesPage({ workspaceId, websiteLink }: { workspaceId: string; websiteLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  const view = useSales(workspaceId);
  const { sales } = view;
  const ranged = view.period === "range";
  const waitingForRange = ranged && !sales.data && (view.badRange || !view.first || !view.last);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold">{t("orders.sales.title")}</h1>
          <p className="max-w-prose text-muted-foreground">{t("orders.sales.intro")}</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="sales-period">{t("orders.sales.period")}</Label>
            <Select value={view.period} onValueChange={(value) => view.setPeriod(value as SalesPeriod)}>
              <SelectTrigger id="sales-period" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIODS.map((period) => (
                  <SelectItem key={period} value={period}>
                    {t(`orders.sales.period.${period}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {ranged && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="sales-from">{t("orders.sales.from")}</Label>
                <DatePicker id="sales-from" value={view.first} onChange={view.setFirst} max={view.last || undefined} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sales-to">{t("orders.sales.to")}</Label>
                <DatePicker id="sales-to" value={view.last} onChange={view.setLast} min={view.first || undefined} />
              </div>
            </>
          )}
        </div>
      </header>

      {view.badRange && (
        <Alert role="alert">
          <AlertDescription>{t("orders.sales.badRange")}</AlertDescription>
        </Alert>
      )}
      {waitingForRange ? null : sales.isPending ? (
        <PageLoader label={t("orders.sales.loading")} />
      ) : sales.isError ? (
        <LoadFailed error={sales.error} what={t("orders.sales.loadFailed")} retry={() => void sales.refetch()} websiteLink={websiteLink} />
      ) : (
        <SalesBody sales={sales.data} />
      )}
    </div>
  );
}

function SalesBody({ sales }: { sales: Sales }) {
  const { t, locale } = useT();
  const money = (amount: number) => (sales.currency ? formatMoney(amount, sales.currency, sales.minorUnits, locale) : formatCount(amount, locale));
  const count = (value: number) => formatCount(value, locale);
  const { period } = sales;
  const nothing = sales.orders.count.now === 0 && sales.orders.count.before === 0 && sales.visits.visits.now === 0 && sales.visits.visits.before === 0;
  const weekday = (day: number) => new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(A_SUNDAY + day * 86_400_000));
  const hourOf = (hour: number) => new Intl.DateTimeFormat(locale, { hour: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2027, 0, 3, hour)));
  const busiest = [...sales.orders.byHour].sort((a, b) => b.orders - a.orders).slice(0, TOP);
  const chart = { xLabel: t("orders.sales.chart.day"), formatX: (x: string) => formatDay(x, locale), emptyText: t("orders.sales.chart.empty"), tableCaption: t("orders.sales.chart.table"), missingText: t("orders.sales.chart.missing") };

  return (
    <div className="space-y-10">
      <p className="text-sm text-muted-foreground">
        {t("orders.sales.compare", { first: formatDay(period.first, locale), last: formatDay(period.last, locale), previousFirst: formatDay(period.previousFirst, locale), previousLast: formatDay(period.previousLast, locale) })}
      </p>
      {nothing && (
        <Alert>
          <AlertDescription>{t("orders.sales.empty")}</AlertDescription>
        </Alert>
      )}
      {sales.money === null && (
        <Alert>
          <AlertDescription>{t("orders.sales.memberNote")}</AlertDescription>
        </Alert>
      )}

      {sales.money && (
        <Section title={t("orders.sales.money")}>
          <Grid>
            <Compared label={t("orders.sales.received")} now={sales.money.received.now} before={sales.money.received.before} format={money} />
            <Compared label={t("orders.sales.delivered")} now={sales.money.delivered.now} before={sales.money.delivered.before} format={money} />
            <Compared label={t("orders.sales.paid")} now={sales.money.paid.now} before={sales.money.paid.before} format={money} />
            <Compared label={t("orders.sales.average")} now={sales.money.averageOrder.now} before={sales.money.averageOrder.before} format={money} />
            <Compared label={t("orders.sales.shipping")} now={sales.money.shipping.now} before={sales.money.shipping.before} format={money} />
            <Compared
              label={t("orders.sales.kept")}
              now={sales.money.kept.now}
              before={sales.money.kept.before}
              format={money}
              note={sales.money.linesWithoutCost > 0 ? t("orders.sales.withoutCost", { count: count(sales.money.linesWithoutCost) }) : t("orders.sales.kept.hint")}
            />
          </Grid>
          <SeriesChart title={t("orders.sales.chart.sales")} kind="stacked" points={sales.orders.byDay.map((day) => ({ x: day.day, sales: day.sales }))} series={[{ key: "sales", label: t("orders.sales.received") }]} formatY={money} {...chart} />
        </Section>
      )}

      <Section title={t("orders.sales.orders")}>
        <Grid>
          <Compared label={t("orders.sales.orderCount")} now={sales.orders.count.now} before={sales.orders.count.before} format={count} note={t("orders.sales.cash", { count: count(sales.orders.cash) })} />
          <Waiting label={t("orders.waiting.received")} waiting={sales.waiting.received} />
          <Waiting label={t("orders.waiting.approved")} waiting={sales.waiting.approved} />
          <Waiting label={t("orders.waiting.shipped")} waiting={sales.waiting.shipped} />
        </Grid>
        <SeriesChart title={t("orders.sales.chart.orders")} kind="stacked" points={sales.orders.byDay.map((day) => ({ x: day.day, orders: day.orders }))} series={[{ key: "orders", label: t("orders.sales.orderCount") }]} formatY={count} {...chart} />
        <div className="grid gap-6 md:grid-cols-3">
          <List title={t("orders.sales.bySource")} rows={sales.orders.bySource.map((row) => ({ key: row.source, name: t(`orders.source.${row.source}`), value: count(row.orders), note: row.sales === null ? undefined : money(row.sales) }))} />
          <List title={t("orders.sales.byHour")} rows={busiest.map((row) => ({ key: `${String(row.weekday)}-${String(row.hour)}`, name: t("orders.sales.byHour.row", { day: weekday(row.weekday), hour: hourOf(row.hour) }), value: count(row.orders) }))} />
          <List
            title={t("orders.sales.ends")}
            rows={sales.ends
              .filter((end) => end.orders > 0)
              .map((end) => ({ key: end.status, name: t(`orders.status.${end.status as OrderStatus}`), value: count(end.orders), note: end.share === null ? undefined : t("orders.sales.ends.share", { share: formatShare(end.share, locale) }) }))}
          />
        </div>
        <Grid>
          {(["approve", "ship", "deliver"] as const).map((step) => (
            <Compared key={step} label={t(`orders.sales.times.${step}`)} now={sales.times[step].now} before={sales.times[step].before} format={(hours) => t("orders.sales.times.hours", { hours: formatCount(hours, locale) })} lowerIsBetter />
          ))}
        </Grid>
      </Section>

      <Section title={t("orders.sales.visits")} note={t("orders.sales.visits.hint")}>
        <Grid>
          <Compared label={t("orders.sales.visitCount")} now={sales.visits.visits.now} before={sales.visits.visits.before} format={count} />
          <Compared label={t("orders.sales.views")} now={sales.visits.views.now} before={sales.visits.views.before} format={count} />
          <Compared label={t("orders.sales.ordered")} now={sales.visits.ordered.now} before={sales.visits.ordered.before} format={(share) => formatShare(share, locale)} />
        </Grid>
        <SeriesChart title={t("orders.sales.chart.visits")} kind="line" points={sales.orders.byDay.map((day) => ({ x: day.day, visits: day.visits }))} series={[{ key: "visits", label: t("orders.sales.visitCount") }]} formatY={count} {...chart} />
        <List title={t("orders.sales.landings")} rows={sales.visits.landings.map((row) => ({ key: row.page, name: t(`orders.page.${row.page}`), value: count(row.visits) }))} />
      </Section>

      <Section title={t("orders.sales.products")}>
        <div className="grid gap-6 md:grid-cols-2">
          {sales.money && <List title={t("orders.sales.byMoney")} rows={sales.products.byMoney.slice(0, TOP).map((item) => ({ key: item.variantId ?? item.productId, name: itemName(item, locale), value: money(item.sales ?? 0), note: t("orders.sales.pieces", { count: count(item.pieces) }) }))} />}
          <List title={t("orders.sales.byPieces")} rows={sales.products.byPieces.slice(0, TOP).map((item) => ({ key: item.variantId ?? item.productId, name: itemName(item, locale), value: t("orders.sales.pieces", { count: count(item.pieces) }) }))} />
          <List title={t("orders.sales.byCategory")} rows={sales.products.byCategory.map((row) => ({ key: row.id, name: localText(row.name, locale), value: t("orders.sales.pieces", { count: count(row.pieces) }), note: row.sales === null ? undefined : money(row.sales) }))} />
          <List title={t("orders.sales.endedBadly")} rows={sales.products.endedBadly.map((item) => ({ key: item.productId, name: localText(item.title, locale), value: t("orders.sales.inOrders", { count: count(item.orders) }) }))} />
        </div>
        {sales.products.soldNothing > 0 && (
          <p className="text-sm text-muted-foreground">
            {t("orders.sales.soldNothing", { count: count(sales.products.soldNothing) })}: {sales.products.soldNothingSome.map((item) => localText(item.title, locale)).join(locale === "ar" ? "، " : ", ")}
          </p>
        )}
      </Section>

      <Section title={t("orders.sales.stock")}>
        <Grid>
          <StatCard label={t("orders.sales.outOfStock")} value={count(sales.stock.outOfStock)} />
          <StatCard label={t("orders.sales.lowStock")} value={count(sales.stock.low)} />
          <StatCard label={t("orders.sales.stockPieces")} value={count(sales.stock.pieces)} />
          {sales.stock.value !== null && <StatCard label={t("orders.sales.stockValue")} value={money(sales.stock.value)} />}
        </Grid>
        <List
          title={t("orders.sales.lasting")}
          rows={sales.stock.lasting.map((item) => ({ key: item.variantId ?? item.productId, name: itemName(item, locale), value: item.days === null ? t("orders.sales.lasting.never") : t("orders.sales.lasting.days", { days: count(item.days) }), note: t("orders.sales.lasting.left", { count: count(item.stock) }) }))}
        />
      </Section>

      <Section title={t("orders.sales.shoppers")}>
        <Grid>
          <StatCard label={t("orders.sales.newShoppers")} value={count(sales.shoppers.new)} />
          <StatCard label={t("orders.sales.returning")} value={count(sales.shoppers.returning)} />
          <StatCard label={t("orders.sales.orderedAgain")} value={sales.shoppers.orderedAgain === null ? "—" : formatShare(sales.shoppers.orderedAgain, locale)} />
        </Grid>
        <div className="grid gap-6 md:grid-cols-2">
          {sales.shoppers.best && <List title={t("orders.sales.best")} rows={sales.shoppers.best.map((shopper, index) => ({ key: `${shopper.name}-${String(index)}`, name: shopper.name, value: money(shopper.total), note: t("orders.sales.inOrders", { count: count(shopper.orders) }) }))} />}
          <List title={t("orders.sales.byPlace")} rows={sales.shoppers.byPlace.map((place) => ({ key: place.key, name: localText(place.name, locale), value: count(place.orders) }))} />
        </div>
      </Section>
    </div>
  );
}

const itemName = (item: Sales["products"]["byPieces"][number], locale: "en" | "ar") => [localText(item.title, locale), item.options.map((option) => localText(option.value, locale)).join(" / ")].filter(Boolean).join(" · ");

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;

/** A number beside the period before, with how it moved. Rising is good unless `lowerIsBetter` (hours a step takes). */
function Compared({ label, now, before, format, note, lowerIsBetter }: { label: string; now: number | null; before: number | null; format: (value: number) => string; note?: string; lowerIsBetter?: boolean }) {
  const { t, locale } = useT();
  const change = changeOf(now, before);
  const good = change && change.kind !== "same" && change.kind !== "new" ? (change.kind === "up") !== Boolean(lowerIsBetter) : null;
  const badge =
    change === null ? null : change.kind === "same" ? (
      <Badge variant="off">{t("orders.sales.same")}</Badge>
    ) : change.kind === "new" ? (
      <Badge variant="info">{t("orders.sales.new")}</Badge>
    ) : (
      <Badge variant={good ? "ok" : "warn"}>{t(change.kind === "up" ? "orders.sales.up" : "orders.sales.down", { change: formatShare(change.share, locale) })}</Badge>
    );
  return (
    <StatCard
      label={label}
      value={now === null ? "—" : format(now)}
      badge={badge}
      hint={
        <>
          <span className="block">{t("orders.sales.before", { value: before === null ? "—" : format(before) })}</span>
          {note && <span className="block">{note}</span>}
        </>
      }
    />
  );
}

function Waiting({ label, waiting }: { label: string; waiting: Sales["waiting"]["received"] }) {
  const { t, locale } = useT();
  return <StatCard label={label} value={formatCount(waiting.count, locale)} hint={waiting.oldestSince ? t("orders.waiting.since", { time: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(waiting.oldestSince)) }) : null} />;
}

/** A short ranked list: a name and its number. Says so when it is empty. */
function List({ title, rows }: { title: string; rows: Array<{ key: string; name: string; value: string; note?: string }> }) {
  const { t } = useT();
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card p-5">
      <h3 className="text-[13px] font-medium text-muted-foreground">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("orders.sales.chart.empty")}</p>
      ) : (
        <ol className="space-y-1.5 text-sm">
          {rows.map((row) => (
            <li key={row.key} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">{row.name}</span>
              <span className="shrink-0 text-end tabular-nums">
                {row.value}
                {row.note && <span className="ms-2 text-muted-foreground">{row.note}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
