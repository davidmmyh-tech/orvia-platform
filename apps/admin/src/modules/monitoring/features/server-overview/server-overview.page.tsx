import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvia/ui/ui/table";
import type { ReactNode } from "react";
import { errorKeyOf } from "@orvia/api-client/form";
import { type MessageKey, useT } from "@/lib/i18n";
import type { MonitoringOverview, RuleStatus } from "../../shared/monitoring.service";
import {
  formatMemory,
  formatMs,
  formatNumber,
  formatPercent,
  formatSeconds,
  formatTime,
  formatUptime,
} from "../../shared/monitoring-format";
import { ApiHealthCard } from "./api-health.card";
import { ChartCard } from "./chart-card";
import { CHARTS, RULE_LABELS, RULE_UNITS, ruleById, type Unit } from "./server-overview.schema";
import { StatTile } from "./stat-tile";
import { useServerOverview } from "./use-server-overview";

const STATE_BADGE = {
  ok: { variant: "ok", label: "monitoring.rules.state.ok" },
  pending: { variant: "warn", label: "monitoring.rules.state.pending" },
  firing: { variant: "bad", label: "monitoring.rules.state.firing" },
} as const satisfies Record<RuleStatus["state"], { variant: string; label: MessageKey }>;

const SUMMARY = {
  ok: { variant: "success", label: "monitoring.summary.ok" },
  pending: { variant: "warning", label: "monitoring.summary.pending" },
  firing: { variant: "destructive", label: "monitoring.summary.firing" },
} as const satisfies Record<RuleStatus["state"], { variant: string; label: MessageKey }>;

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** Health and performance of the API server: tiles, live charts, alert rules and slow routes. */
export function ServerOverviewPage() {
  const { t, locale } = useT();
  const { overview, isPending, error, isStale, overall } = useServerOverview();

  const unit = (value: number, kind: Unit | "count") =>
    kind === "percent" ? formatPercent(value, locale) : kind === "ms" ? formatMs(value, locale) : formatNumber(value, locale);
  const rule = (id: Parameters<typeof ruleById>[1]) => ruleById(overview, id);

  return (
    <div className="space-y-8">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
        </Alert>
      )}

      {overview && (
        <div className="space-y-2">
          {overview.sampledAt ? (
            <Alert variant={SUMMARY[overall.state].variant}>
              <AlertDescription>{t(SUMMARY[overall.state].label, { count: formatNumber(overall.count, locale) })}</AlertDescription>
            </Alert>
          ) : (
            <Alert>
              <AlertDescription>{t("monitoring.waiting")}</AlertDescription>
            </Alert>
          )}
          <p className={`text-[13px] text-muted-foreground ${isStale ? "opacity-60" : ""}`}>
            {overview.sampledAt && t("monitoring.updatedAt", { time: formatTime(overview.sampledAt, locale) })}
            {overview.sampledAt && " · "}
            {t("monitoring.inMemory")}
          </p>
        </div>
      )}

      <Tiles overview={overview} isPending={isPending} unit={unit} rule={rule} />

      {overview && overview.series.length > 0 && (
        <Section title={t("monitoring.chart.title")}>
          <div className="grid gap-4 lg:grid-cols-2">
            {CHARTS.map((spec) => (
              <ChartCard
                key={spec.id}
                spec={spec}
                series={overview.series}
                format={(value) => unit(value, spec.unit)}
                limit={spec.rule ? rule(spec.rule).setting?.threshold : undefined}
              />
            ))}
          </div>
        </Section>
      )}

      <Section title={t("monitoring.rules.title")} description={t("monitoring.rules.description")}>
        <Table density="compact" aria-busy={isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("monitoring.rules.column.rule")}</TableHead>
              <TableHead>{t("monitoring.rules.column.limit")}</TableHead>
              <TableHead className="text-end">{t("monitoring.rules.column.now")}</TableHead>
              <TableHead>{t("monitoring.rules.column.state")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending && <TableLoadingRows columns={4} rows={7} />}
            {overview?.ruleSettings.map((setting) => {
              const status = overview.rules.find((r) => r.id === setting.id);
              const kind = RULE_UNITS[setting.id];
              const badge = STATE_BADGE[status?.state ?? "ok"];
              return (
                <TableRow key={setting.id}>
                  <TableRowHeader>{t(RULE_LABELS[setting.id])}</TableRowHeader>
                  <TableCell className="text-muted-foreground">
                    {t("monitoring.rules.limit", { value: unit(setting.threshold, kind), duration: formatSeconds(setting.forSeconds, locale) })}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {status?.value === null || status?.value === undefined ? t("monitoring.rules.notMeasured") : unit(status.value, kind)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={badge.variant}>{t(badge.label)}</Badge>
                      {status?.since && status.state !== "ok" && (
                        <span className="text-[13px] text-muted-foreground">
                          {t("monitoring.rules.since", { time: formatTime(status.since, locale) })}
                        </span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Section>

      <Section title={t("monitoring.routes.title")} description={t("monitoring.routes.description")}>
        <Table density="compact" aria-busy={isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("monitoring.routes.column.route")}</TableHead>
              <TableHead className="text-end">{t("monitoring.routes.column.count")}</TableHead>
              <TableHead className="text-end">{t("monitoring.routes.column.errors")}</TableHead>
              <TableHead className="text-end">{t("monitoring.routes.column.p95")}</TableHead>
              <TableHead className="text-end">{t("monitoring.routes.column.max")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending && <TableLoadingRows columns={5} />}
            {overview?.routes.length === 0 && <TableEmpty colSpan={5} title={t("monitoring.routes.empty")} />}
            {overview?.routes.map((route) => (
              <TableRow key={`${route.method} ${route.route}`}>
                <TableRowHeader>
                  <RouteName method={route.method} route={route.route} />
                </TableRowHeader>
                <TableCell className="text-end tabular-nums">{formatNumber(route.count, locale, 0)}</TableCell>
                <TableCell className="text-end tabular-nums">
                  {route.errors5xx > 0 ? <Badge variant="bad">{formatNumber(route.errors5xx, locale, 0)}</Badge> : formatNumber(0, locale)}
                </TableCell>
                <TableCell className="text-end tabular-nums">{formatMs(route.p95Ms, locale)}</TableCell>
                <TableCell className="text-end tabular-nums">{formatMs(route.maxMs, locale)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>

      <div className="grid gap-4 md:grid-cols-2">
        <ServerCard overview={overview} />
        <ApiHealthCard />
      </div>
    </div>
  );
}

function RouteName({ method, route }: { method: string; route: string }) {
  const { t } = useT();
  const special: Record<string, MessageKey> = { "(unmatched)": "monitoring.routes.unmatched", "(other routes)": "monitoring.routes.other" };
  const name = special[route];
  return (
    <span dir="ltr" className="inline-flex items-center gap-2 font-mono text-[13px]">
      <span className="font-semibold">{method}</span>
      {name ? <span className="font-sans text-muted-foreground">{t(name)}</span> : <span className="break-all">{route}</span>}
    </span>
  );
}

type TilesProps = {
  overview: MonitoringOverview | undefined;
  isPending: boolean;
  unit: (value: number, kind: Unit | "count") => string;
  rule: (id: keyof typeof RULE_UNITS) => ReturnType<typeof ruleById>;
};

function Tiles({ overview, isPending, unit, rule }: TilesProps) {
  const { t, locale } = useT();
  const p = overview?.process;
  const h = overview?.host;
  const db = overview?.database;
  const r = overview?.requests;
  const dash = isPending ? t("common.loading") : "—";
  const state = (id: keyof typeof RULE_UNITS) => rule(id).status?.state;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-busy={isPending || undefined}>
      <StatTile label={t("monitoring.tile.uptime")} value={p ? formatUptime(p.uptimeSeconds, locale) : dash} />
      <StatTile label={t("monitoring.tile.cpu")} value={p ? unit(p.cpuPercent, "percent") : dash} hint={t("monitoring.tile.cpuHint")} state={state("cpu")} />
      <StatTile
        label={t("monitoring.tile.heap")}
        value={p ? unit(p.heapPercent, "percent") : dash}
        hint={p && t("monitoring.tile.heapHint", { used: formatMemory(p.heapUsedMb, locale), limit: formatMemory(p.heapLimitMb, locale) })}
        state={state("heap")}
      />
      <StatTile label={t("monitoring.tile.rss")} value={p ? formatMemory(p.rssMb, locale) : dash} />
      <StatTile
        label={t("monitoring.tile.hostMemory")}
        value={h ? unit(h.memoryUsedPercent, "percent") : dash}
        hint={h && t("monitoring.tile.hostMemoryHint", { total: formatMemory(h.memoryTotalMb, locale) })}
        state={state("hostMemory")}
      />
      <StatTile
        label={t("monitoring.tile.disk")}
        value={h ? (h.diskUsedPercent === null ? t("monitoring.tile.diskUnknown") : unit(h.diskUsedPercent, "percent")) : dash}
        hint={h?.diskTotalGb != null ? t("monitoring.tile.diskHint", { total: formatMemory(h.diskTotalGb * 1024, locale) }) : undefined}
        state={state("disk")}
      />
      <StatTile
        label={t("monitoring.tile.eventLoop")}
        value={p ? formatMs(p.eventLoopLagP99Ms, locale) : dash}
        hint={p && t("monitoring.tile.eventLoopHint", { p50: formatMs(p.eventLoopLagP50Ms, locale) })}
        state={state("eventLoop")}
      />
      <StatTile
        label={t("monitoring.tile.requests")}
        value={r ? formatNumber(r.requestsPerMinute, locale, 0) : dash}
        hint={r && t("monitoring.tile.requestsHint", { p95: formatMs(r.p95Ms, locale), inFlight: formatNumber(r.inFlight, locale, 0) })}
      />
      <StatTile
        label={t("monitoring.tile.errors")}
        value={r ? unit(r.errorRatePercent, "percent") : dash}
        hint={r && t("monitoring.tile.errorsHint", { count: formatNumber(r.errors5xx, locale, 0) })}
        state={state("serverErrors")}
      />
      <StatTile
        label={t("monitoring.tile.database")}
        value={db ? (db.pingMs === null ? t("monitoring.tile.databaseDown") : formatMs(db.pingMs, locale)) : dash}
        state={state("database")}
      />
    </div>
  );
}

function ServerCard({ overview }: { overview: MonitoringOverview | undefined }) {
  const { t, locale } = useT();
  const p = overview?.process;
  const h = overview?.host;
  const load = h?.loadAverage.some((value) => value > 0)
    ? h.loadAverage.map((value) => formatNumber(value, locale, 2)).join(" · ")
    : t("monitoring.server.loadNone");
  const rows: [MessageKey, ReactNode][] = [
    ["monitoring.server.node", p ? <span dir="ltr">{p.nodeVersion}</span> : "—"],
    ["monitoring.server.platform", h?.platform ?? "—"],
    ["monitoring.server.cpus", h ? formatNumber(h.cpuCount, locale, 0) : "—"],
    ["monitoring.server.load", h ? load : "—"],
  ];

  return (
    <section aria-labelledby="server-title" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
      <h2 id="server-title" className="text-base font-semibold">
        {t("monitoring.server.title")}
      </h2>
      <dl className="space-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">{t(label)}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
