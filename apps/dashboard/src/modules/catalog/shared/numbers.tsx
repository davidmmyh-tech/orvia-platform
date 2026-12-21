import { DatePicker } from "@orvistra/ui/app/date-picker";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { formatDay, formatShare } from "./order-rules";
import type { Sales, SalesPeriod } from "./orders.service";
import { changeOf } from "./period-view";
import type { PeriodState } from "./use-period";

/** What the pages of a store's numbers share: the period picked, sections, and a number beside the one before. UI only. */

const PERIODS = ["today", "7d", "30d", "month", "range"] as const satisfies readonly SalesPeriod[];

/** The page's title with its period; what is wrong with a range is said under it. */
export function NumbersHeader({ title, intro, state }: { title: string; intro: string; state: PeriodState }) {
  const { t } = useT();
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold">{title}</h1>
          <p className="max-w-prose text-muted-foreground">{intro}</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="numbers-period">{t("orders.sales.period")}</Label>
            <Select value={state.period} onValueChange={(value) => state.setPeriod(value as SalesPeriod)}>
              <SelectTrigger id="numbers-period" className="w-44">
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
          {state.ranged && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="numbers-from">{t("orders.sales.from")}</Label>
                <DatePicker id="numbers-from" value={state.first} onChange={state.setFirst} max={state.last || undefined} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="numbers-to">{t("orders.sales.to")}</Label>
                <DatePicker id="numbers-to" value={state.last} onChange={state.setLast} min={state.first || undefined} />
              </div>
            </>
          )}
        </div>
      </header>
      {state.badRange && (
        <Alert role="alert">
          <AlertDescription>{t("orders.sales.badRange")}</AlertDescription>
        </Alert>
      )}
    </>
  );
}

/** Which days the numbers are of, and which they are beside. */
export function PeriodLine({ period }: { period: Sales["period"] }) {
  const { t, locale } = useT();
  return (
    <p className="text-sm text-muted-foreground">
      {t("orders.sales.compare", { first: formatDay(period.first, locale), last: formatDay(period.last, locale), previousFirst: formatDay(period.previousFirst, locale), previousLast: formatDay(period.previousLast, locale) })}
    </p>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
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

export const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;

/** A number beside the period before, with how it moved. Rising is good unless `lowerIsBetter` (hours a step takes). */
export function Compared({ label, now, before, format, note, lowerIsBetter }: { label: string; now: number | null; before: number | null; format: (value: number) => string; note?: string; lowerIsBetter?: boolean }) {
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
