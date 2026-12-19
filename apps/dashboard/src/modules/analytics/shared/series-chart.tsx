import { SeriesChart as Chart } from "@orvistra/ui/app/series-chart";
import type { ComponentProps } from "react";
import { useT } from "@/lib/i18n";

export type { Point, Series } from "@orvistra/ui/app/series-chart";

/** The shared chart card with analytics' own words: what it says when empty, and for a number a channel does not give. */
export function SeriesChart(props: Omit<ComponentProps<typeof Chart>, "emptyText" | "tableCaption" | "missingText">) {
  const { t } = useT();
  return <Chart {...props} emptyText={t("analytics.chart.empty")} tableCaption={t("analytics.chart.table", { title: props.title })} missingText={t("analytics.notGiven")} />;
}
