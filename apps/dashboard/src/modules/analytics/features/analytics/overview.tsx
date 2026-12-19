import { Loader } from "@orvistra/ui/app/loader";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Overview, Patterns, Range, Scope, Tile, TileMetric } from "../../shared/analytics.service";
import { LoadFailed, Num, Panel } from "../../shared/parts";
import { PostLine } from "../../shared/post-line";
import { type Point, SeriesChart } from "../../shared/series-chart";
import { type AnalyticsFormat, useAnalyticsFormat } from "../../shared/use-analytics-format";
import { usePatterns } from "./use-analytics";

const ENGAGEMENTS = ["likes", "comments", "shares", "saves"] as const;
const SIDE_BY_SIDE = ["followers", "reach", "engagements", "engagementRate", "posts"] as const satisfies readonly TileMetric[];

const tileOf = (tiles: Tile[], metric: TileMetric) => tiles.find((tile) => tile.metric === metric);
const written = (metric: TileMetric, format: AnalyticsFormat) => (metric === "engagementRate" ? format.share : format.short);

/** One number of the period, with how far it moved from the period before and which channels it leaves out. */
function TileCard({ tile, range }: { tile: Tile; range: Range }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const Arrow = tile.change !== null && tile.change < 0 ? TrendingDown : TrendingUp;
  return (
    <StatCard
      label={t(`analytics.metric.${tile.metric}`)}
      value={<Num value={tile.value} format={written(tile.metric, format)} />}
      hint={
        <>
          {tile.change === null ? (
            <p>{t(tile.value === null ? "analytics.notGiven.long" : "analytics.change.none")}</p>
          ) : (
            <p className="flex items-center gap-1">
              {tile.change !== 0 && <Arrow aria-hidden className="size-3.5 shrink-0" />}
              <span>{t(range.days === 1 ? "analytics.change.day" : "analytics.change.days", { change: format.moved(tile.change), days: range.days })}</span>
            </p>
          )}
          {tile.value !== null && tile.leftOut.length > 0 && <p>{t("analytics.leftOut", { channels: format.list(tile.leftOut.map((channel) => t(`brief.channel.${channel}`))) })}</p>}
        </>
      }
    />
  );
}

/** When posts do best: weekdays down, the hours of the day across, each hour that held a post shaded by its posts' mean engagement rate. */
function BestTimes({ patterns }: { patterns: Patterns }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  if (patterns.times.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{t("analytics.times.few", { count: patterns.timesMinPosts, posts: patterns.posts })}</p>;
  const cellOf = new Map(patterns.times.map((cell) => [`${String(cell.weekday)}:${String(cell.hour)}`, cell]));
  const highest = Math.max(...patterns.times.map((cell) => cell.engagementRate ?? 0));
  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[640px] border-separate border-spacing-0.5 text-[11px] text-muted-foreground">
        <caption className="sr-only">{t("analytics.times.title")}</caption>
        <thead>
          <tr>
            <td />
            {hours.map((hour) => (
              <th key={hour} scope="col" className="font-medium">
                {/* Every third hour is written; each is named for screen readers. */}
                <span aria-hidden>{hour % 3 === 0 ? format.hour(hour) : ""}</span>
                <span className="sr-only">{format.hour(hour)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[1, 2, 3, 4, 5, 6, 7].map((weekday) => (
            <tr key={weekday}>
              <th scope="row" className="pe-2 text-start font-medium">
                {format.weekday(weekday)}
              </th>
              {hours.map((hour) => {
                const cell = cellOf.get(`${String(weekday)}:${String(hour)}`);
                if (!cell) return <td key={hour} className="h-7 rounded-sm bg-subtle" />;
                const text = t("analytics.times.cell", { posts: cell.posts, rate: cell.engagementRate === null ? t("analytics.notGiven") : format.share(cell.engagementRate) });
                // The strongest hour is the full colour; the others a share of it, never fainter than a fifth.
                const strength = cell.engagementRate === null || highest === 0 ? 20 : Math.round(20 + 80 * (cell.engagementRate / highest));
                return (
                  <td key={hour} className="h-7 p-0">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="size-full rounded-sm" style={{ backgroundColor: `color-mix(in oklab, var(--color-chart-1) ${String(strength)}%, transparent)` }}>
                          <span className="sr-only">{text}</span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        {format.weekday(weekday)} {format.hour(hour)}: {text}
                      </TooltipContent>
                    </Tooltip>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The Overview tab (social-analytics.md, The pages): the period's numbers as tiles, how they moved
 * by day (or through today, when the period is one day), the channels side by side, when and what
 * kind of post does best, and the best posts. `overview` is the page's own read; what posts have
 * in common is read here. UI only.
 */
export function OverviewTab({ workspaceId, scope, overview }: { workspaceId: string; scope: Scope; overview: Overview }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const patterns = usePatterns(workspaceId, scope);
  const { range } = overview;
  const channelName = (channel: string) => t(`brief.channel.${channel}` as never);
  const dayLabel = t("analytics.chart.day");

  const days: Point[] = overview.days.map((day) => ({ ...day, x: day.day }));
  const followers: Point[] = overview.days.map((day) => ({ x: day.day, ...Object.fromEntries(overview.followers.map((line) => [line.channel, line.points.find((point) => point.day === day.day)?.followers ?? null])) }));
  const times = [...new Set(overview.readings.map((reading) => reading.at))];
  const readings: Point[] = times.map((at) => ({ x: at, ...Object.fromEntries(overview.readings.filter((reading) => reading.at === at).map((reading) => [reading.channel, reading.engagements])) }));
  const lines = overview.followers.map((line) => ({ key: line.channel, label: channelName(line.channel) }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {overview.tiles.map((tile) => (
          <TileCard key={tile.metric} tile={tile} range={range} />
        ))}
      </div>

      {range.days === 1 ? (
        <SeriesChart title={t("analytics.chart.today")} note={t("analytics.chart.today.note")} kind="line" points={readings} series={lines} xLabel={t("analytics.chart.time")} formatX={format.time} formatY={format.short} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          <SeriesChart title={t("analytics.chart.followers")} kind="line" fromZero={false} points={followers} series={lines} xLabel={dayLabel} formatX={format.day} formatY={format.short} formatValue={format.whole} />
          <SeriesChart title={t("analytics.chart.reach")} note={t("analytics.chart.reach.note")} kind="line" points={days} series={[{ key: "reach", label: t("analytics.metric.reach") }, { key: "impressions", label: t("analytics.metric.impressions") }]} xLabel={dayLabel} formatX={format.day} formatY={format.short} formatValue={format.whole} />
          <SeriesChart title={t("analytics.chart.engagements")} kind="stacked" points={days} series={ENGAGEMENTS.map((key) => ({ key, label: t(`analytics.metric.${key}`) }))} xLabel={dayLabel} formatX={format.day} formatY={format.short} formatValue={format.whole} />
          <SeriesChart title={t("analytics.chart.rate")} kind="line" points={days} series={[{ key: "engagementRate", label: t("analytics.metric.engagementRate") }]} xLabel={dayLabel} formatX={format.day} formatY={format.share} />
        </div>
      )}

      <Panel title={t("analytics.channels.title")} note={t("analytics.channels.note")}>
        <Table density="compact">
          <TableHeader>
            <TableRow>
              <TableHead>{t("analytics.col.channel")}</TableHead>
              {SIDE_BY_SIDE.map((metric) => (
                <TableHead key={metric} className="text-end">
                  {t(`analytics.metric.${metric}`)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {overview.channels.map((channel) => (
              <TableRow key={channel.channel}>
                <TableRowHeader>{channelName(channel.channel)}</TableRowHeader>
                {SIDE_BY_SIDE.map((metric) => (
                  <TableCell key={metric} className="text-end">
                    <Num value={tileOf(channel.tiles, metric)?.value ?? null} format={written(metric, format)} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>

      {patterns.isPending ? (
        <div className="flex h-64 items-center justify-center rounded-2xl border bg-card">
          <Loader />
        </div>
      ) : patterns.isError ? (
        <LoadFailed error={patterns.error} onRetry={() => void patterns.refetch()} retrying={patterns.isFetching} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title={t("analytics.times.title")} note={t("analytics.times.note")}>
            <BestTimes patterns={patterns.data} />
          </Panel>
          <Panel title={t("analytics.kinds.title")} note={t("analytics.kinds.note")}>
            {patterns.data.kinds.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("analytics.posts.none")}</p>
            ) : (
              <Table density="compact">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("analytics.col.kind")}</TableHead>
                    <TableHead className="text-end">{t("analytics.metric.posts")}</TableHead>
                    <TableHead className="text-end">{t("analytics.kinds.reach")}</TableHead>
                    <TableHead className="text-end">{t("analytics.kinds.rate")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {patterns.data.kinds.map((kind) => (
                    <TableRow key={kind.kind}>
                      <TableRowHeader>{t(`analytics.kind.${kind.kind}`)}</TableRowHeader>
                      <TableCell className="text-end tabular-nums">{format.whole(kind.posts)}</TableCell>
                      <TableCell className="text-end">
                        <Num value={kind.averageReach} format={format.short} />
                      </TableCell>
                      <TableCell className="text-end">
                        <Num value={kind.engagementRate} format={format.share} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Panel>
        </div>
      )}

      <Panel title={t("analytics.best.title")} note={t("analytics.best.note")}>
        {overview.bestPosts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("analytics.posts.none")}</p>
        ) : (
          <ul className="-mx-2">
            {overview.bestPosts.map((post) => (
              <PostLine key={post.id} workspaceId={workspaceId} post={post} />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
