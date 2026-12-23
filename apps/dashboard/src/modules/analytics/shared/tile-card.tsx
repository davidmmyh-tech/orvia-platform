import { StatCard } from "@orvistra/ui/app/stat-card";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Range, Tile, TileMetric } from "./analytics.service";
import { Num } from "./parts";
import { type AnalyticsFormat, useAnalyticsFormat } from "./use-analytics-format";

/** How a metric's value is written: a rate as a share, the rest short. */
export const written = (metric: TileMetric, format: AnalyticsFormat) => (metric === "engagementRate" ? format.share : format.short);

/** One number of the period, with how far it moved from the period before and which channels it leaves out (the Overview tab, the home). */
export function TileCard({ tile, range }: { tile: Tile; range: Range }) {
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
