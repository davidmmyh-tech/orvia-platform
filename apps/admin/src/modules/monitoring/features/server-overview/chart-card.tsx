import { useT } from "@/lib/i18n";
import type { MonitoringSample } from "../../shared/monitoring.service";
import { formatTime } from "../../shared/monitoring-format";
import { LineChart, lastValueIndex } from "./line-chart";
import type { ChartSpec } from "./server-overview.schema";

type Props = {
  spec: ChartSpec;
  series: MonitoringSample[];
  format: (value: number) => string;
  limit?: number;
};

/** One measure over the live history, with its newest value and a table view of every sample. */
export function ChartCard({ spec, series, format, limit }: Props) {
  const { t, locale } = useT();
  const label = t(spec.label);
  const points = series.map((sample) => ({ at: sample.at, value: spec.value(sample) }));
  const newestIndex = lastValueIndex(points);
  const newest = newestIndex === -1 ? null : points[newestIndex]!.value;

  return (
    <figure className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-5">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        <span className="font-display text-xl font-bold tabular-nums">{newest === null ? "—" : format(newest)}</span>
      </figcaption>
      <LineChart
        label={label}
        points={points}
        format={format}
        minMax={spec.fullScale ? 100 : 0}
        limit={limit === undefined ? undefined : { value: limit, label: t("monitoring.chart.limit", { value: format(limit) }) }}
      />
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">{t("monitoring.chart.table")}</summary>
        <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <caption className="sr-only">{label}</caption>
            <thead className="sticky top-0 bg-card">
              <tr>
                <th scope="col" className="px-3 py-2 text-start font-medium text-muted-foreground">{t("monitoring.chart.time")}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium text-muted-foreground">{t("monitoring.chart.value")}</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((point) => (
                <tr key={point.at} className="border-t border-border">
                  <td className="px-3 py-1.5 tabular-nums">{formatTime(point.at, locale)}</td>
                  <td className="px-3 py-1.5 text-end tabular-nums">{point.value === null ? t("monitoring.chart.gap") : format(point.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
