import { errorText } from "@/lib/error-text";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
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
} from "@orvistra/ui/ui/table";
import type { ReactNode } from "react";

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
import { ruleBadge } from "./rule-badge";
import { useServerOverview } from "./use-server-overview";

const STATE_BADGE = {
  ok: { variant: "ok", label: "OK" },
  pending: { variant: "warn", label: "Watch" },
  firing: { variant: "bad", label: "Alert" },
} as const satisfies Record<RuleStatus["state"], { variant: string; label: string }>;

const SUMMARY = {
  ok: { variant: "success", label: () => "Everything is within its limits." },
  pending: {
    variant: "warning",
    label: (count: string) => `${count} watched: above a limit, not for long enough to alert yet.`,
  },
  firing: {
    variant: "destructive",
    label: (count: string) => `${count} above a limit for too long. Look at the alerts below.`,
  },
} as const satisfies Record<
  RuleStatus["state"],
  { variant: string; label: (count: string) => string }
>;

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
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
  const locale = "en";
  const { overview, isPending, error, isStale, overall } = useServerOverview();

  const unit = (value: number, kind: Unit | "count") =>
    kind === "percent"
      ? formatPercent(value, locale)
      : kind === "ms"
        ? formatMs(value, locale)
        : formatNumber(value, locale);
  const rule = (id: Parameters<typeof ruleById>[1]) => ruleById(overview, id);

  return (
    <div className="space-y-8">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(error)}</AlertDescription>
        </Alert>
      )}

      {overview && (
        <div className="space-y-2">
          {overview.sampledAt ? (
            <Alert variant={SUMMARY[overall.state].variant}>
              <AlertDescription>
                {SUMMARY[overall.state].label(formatNumber(overall.count, locale))}
              </AlertDescription>
            </Alert>
          ) : (
            <Alert>
              <AlertDescription>
                The first sample arrives within 5 seconds of a start.
              </AlertDescription>
            </Alert>
          )}
          <p className={`text-[13px] text-muted-foreground ${isStale ? "opacity-60" : ""}`}>
            {overview.sampledAt && `Updated ${formatTime(overview.sampledAt, locale)}`}
            {overview.sampledAt && " · "}
            Kept in memory for 30 minutes. A restart of the API starts over.
          </p>
        </div>
      )}

      <Tiles overview={overview} isPending={isPending} unit={unit} rule={rule} />

      {overview && overview.series.length > 0 && (
        <Section title="Last 30 minutes">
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

      <Section
        title="Alerts"
        description="An alert goes off when its value stays above the limit for the whole time shown."
      >
        <Table density="compact" aria-busy={isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Watches</TableHead>
              <TableHead>Goes off when</TableHead>
              <TableHead className="text-end">Now</TableHead>
              <TableHead>State</TableHead>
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
                  <TableRowHeader>{RULE_LABELS[setting.id]}</TableRowHeader>
                  <TableCell className="text-muted-foreground">
                    {`above ${unit(setting.threshold, kind)} for ${formatSeconds(setting.forSeconds, locale)}`}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {status?.value === null || status?.value === undefined
                      ? "—"
                      : unit(status.value, kind)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      {status?.since && status.state !== "ok" && (
                        <span className="text-[13px] text-muted-foreground">
                          {`since ${formatTime(status.since, locale)}`}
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

      <Section
        title="Slowest routes"
        description="Since the API started. Grouped by route, never by the full address."
      >
        <Table density="compact" aria-busy={isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Route</TableHead>
              <TableHead className="text-end">Requests</TableHead>
              <TableHead className="text-end">Server errors</TableHead>
              <TableHead className="text-end">p95</TableHead>
              <TableHead className="text-end">Slowest</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending && <TableLoadingRows columns={5} />}
            {overview?.routes.length === 0 && <TableEmpty colSpan={5} title="No requests yet." />}
            {overview?.routes.map((route) => (
              <TableRow key={`${route.method} ${route.route}`}>
                <TableRowHeader>
                  <RouteName method={route.method} route={route.route} />
                </TableRowHeader>
                <TableCell className="text-end tabular-nums">
                  {formatNumber(route.count, locale, 0)}
                </TableCell>
                <TableCell className="text-end tabular-nums">
                  {route.errors5xx > 0 ? (
                    <Badge variant="bad">{formatNumber(route.errors5xx, locale, 0)}</Badge>
                  ) : (
                    formatNumber(0, locale)
                  )}
                </TableCell>
                <TableCell className="text-end tabular-nums">
                  {formatMs(route.p95Ms, locale)}
                </TableCell>
                <TableCell className="text-end tabular-nums">
                  {formatMs(route.maxMs, locale)}
                </TableCell>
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
  const special: Record<string, string> = {
    "(unmatched)": "Unknown address",
    "(other routes)": "Other routes",
  };
  const name = special[route];
  return (
    <span dir="ltr" className="inline-flex items-center gap-2 font-mono text-[13px]">
      <span className="font-semibold">{method}</span>
      {name ? (
        <span className="font-sans text-muted-foreground">{name}</span>
      ) : (
        <span className="break-all">{route}</span>
      )}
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
  const locale = "en";
  const p = overview?.process;
  const h = overview?.host;
  const db = overview?.database;
  const r = overview?.requests;
  const dash = isPending ? "Loading…" : "—";
  const state = (id: keyof typeof RULE_UNITS) => rule(id).status?.state;

  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5"
      aria-busy={isPending || undefined}
    >
      <StatCard label="Uptime" value={p ? formatUptime(p.uptimeSeconds, locale) : dash} />
      <StatCard
        label="CPU"
        value={p ? unit(p.cpuPercent, "percent") : dash}
        hint="of one core"
        badge={ruleBadge(state("cpu"))}
      />
      <StatCard
        label="Heap"
        value={p ? unit(p.heapPercent, "percent") : dash}
        hint={
          p && `${formatMemory(p.heapUsedMb, locale)} of ${formatMemory(p.heapLimitMb, locale)}`
        }
        badge={ruleBadge(state("heap"))}
      />
      <StatCard label="Process memory" value={p ? formatMemory(p.rssMb, locale) : dash} />
      <StatCard
        label="Server memory"
        value={h ? unit(h.memoryUsedPercent, "percent") : dash}
        hint={h && `of ${formatMemory(h.memoryTotalMb, locale)}`}
        badge={ruleBadge(state("hostMemory"))}
      />
      <StatCard
        label="Disk"
        value={
          h
            ? h.diskUsedPercent === null
              ? "Not readable"
              : unit(h.diskUsedPercent, "percent")
            : dash
        }
        hint={
          h?.diskTotalGb != null ? `of ${formatMemory(h.diskTotalGb * 1024, locale)}` : undefined
        }
        badge={ruleBadge(state("disk"))}
      />
      <StatCard
        label="Event-loop delay"
        value={p ? formatMs(p.eventLoopLagP99Ms, locale) : dash}
        hint={p && `p99, p50 ${formatMs(p.eventLoopLagP50Ms, locale)}`}
        badge={ruleBadge(state("eventLoop"))}
      />
      <StatCard
        label="Requests a minute"
        value={r ? formatNumber(r.requestsPerMinute, locale, 0) : dash}
        hint={
          r &&
          `p95 ${formatMs(r.p95Ms, locale)} · ${formatNumber(r.inFlight, locale, 0)} in progress`
        }
      />
      <StatCard
        label="Server errors"
        value={r ? unit(r.errorRatePercent, "percent") : dash}
        hint={r && `${formatNumber(r.errors5xx, locale, 0)} in the last minute`}
        badge={ruleBadge(state("serverErrors"))}
      />
      <StatCard
        label="Database"
        value={db ? (db.pingMs === null ? "No answer" : formatMs(db.pingMs, locale)) : dash}
        badge={ruleBadge(state("database"))}
      />
    </div>
  );
}

function ServerCard({ overview }: { overview: MonitoringOverview | undefined }) {
  const locale = "en";
  const p = overview?.process;
  const h = overview?.host;
  const load = h?.loadAverage.some((value) => value > 0)
    ? h.loadAverage.map((value) => formatNumber(value, locale, 2)).join(" · ")
    : "Not on this system";
  const rows: [string, ReactNode][] = [
    ["Node.js", p ? <span dir="ltr">{p.nodeVersion}</span> : "—"],
    ["System", h?.platform ?? "—"],
    ["Cores", h ? formatNumber(h.cpuCount, locale, 0) : "—"],
    ["Load (1, 5, 15 min)", h ? load : "—"],
  ];

  return (
    <section
      aria-labelledby="server-title"
      className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5"
    >
      <h2 id="server-title" className="text-base font-semibold">
        Server
      </h2>
      <dl className="space-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
