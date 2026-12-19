import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "../ui/chart";

export type Series = { key: string; label: string };
export type Point = { x: string } & Record<string, number | string | null>;

/** The chart tokens, in the order series take them (design skill: never a colour of our own). */
const COLOURS = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)", "var(--color-chart-5)"];

/**
 * One chart in a card: lines, or bars stacked on each other, over the points given (days, or
 * times). Under it, for screen readers, a table of the same numbers; the drawing itself is hidden
 * from them. It reads from the right in a right-to-left page. With nothing to draw it says so, in
 * the room the chart would take. Its words come in as props: it knows no app.
 */
export function SeriesChart({
  title,
  note,
  kind,
  points,
  series,
  xLabel,
  formatX,
  formatY,
  formatValue = formatY,
  fromZero = true,
  emptyText,
  tableCaption,
  missingText,
}: {
  title: string;
  note?: ReactNode;
  kind: "line" | "stacked";
  /** Lines only: false lets the scale follow the numbers, for a total that moves little against its size (followers). Bars always start at 0. */
  fromZero?: boolean;
  points: Point[];
  series: Series[];
  /** The heading of the table's first column: what a point is. */
  xLabel: string;
  formatX: (x: string) => string;
  /** A number on the axis. */
  formatY: (value: number) => string;
  /** A number in the tooltip and the table: `formatY` when not given. */
  formatValue?: (value: number) => string;
  /** Said in the chart's place when no point holds a number. */
  emptyText: string;
  /** The name of the table of the same numbers. */
  tableCaption: string;
  /** Read in a cell of that table that holds no number. */
  missingText: string;
}) {
  const { dir } = useI18n<SharedKey>();
  const rtl = dir === "rtl";
  const config = Object.fromEntries(series.map((each, index) => [each.key, { label: each.label, color: COLOURS[index % COLOURS.length] }])) satisfies ChartConfig;
  const empty = !points.some((point) => series.some((each) => typeof point[each.key] === "number"));
  const axes = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="x" tickFormatter={formatX} reversed={rtl} tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} />
      <YAxis orientation={rtl ? "right" : "left"} tickFormatter={formatY} tickLine={false} axisLine={false} width={48} allowDecimals domain={kind === "line" && !fromZero ? ["auto", "auto"] : [0, "auto"]} />
      <ChartTooltip
        content={
          <ChartTooltipContent
            labelFormatter={(_, payload) => formatX(String((payload[0]?.payload as Point | undefined)?.x ?? ""))}
            formatter={(value, name, item) => (
              <>
                <span className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} />
                <span className="text-muted-foreground">{config[String(name)]?.label ?? name}</span>
                <span className="ms-auto ps-3 font-semibold tabular-nums">{typeof value === "number" ? formatValue(value) : String(value)}</span>
              </>
            )}
          />
        }
      />
      {series.length > 1 && <ChartLegend content={<ChartLegendContent className="flex-wrap" />} />}
    </>
  );
  return (
    <section aria-label={title} className="relative space-y-3 rounded-2xl border bg-card p-5">
      <div className="space-y-1">
        <h3 className="text-base font-semibold">{title}</h3>
        {note && <p className="text-[13px] text-muted-foreground">{note}</p>}
      </div>
      {empty ? (
        <p className="flex h-64 items-center justify-center text-center text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <>
          <ChartContainer config={config} aria-hidden className="aspect-auto h-64 w-full">
            {kind === "line" ? (
              <LineChart data={points} margin={{ top: 8, left: 4, right: 4 }}>
                {axes}
                {series.map((each) => (
                  <Line key={each.key} dataKey={each.key} type="monotone" stroke={`var(--color-${each.key})`} strokeWidth={2} dot={points.length === 1} connectNulls isAnimationActive={false} />
                ))}
              </LineChart>
            ) : (
              <BarChart data={points} margin={{ top: 8, left: 4, right: 4 }}>
                {axes}
                {series.map((each) => (
                  <Bar key={each.key} dataKey={each.key} stackId="all" fill={`var(--color-${each.key})`} isAnimationActive={false} />
                ))}
              </BarChart>
            )}
          </ChartContainer>
          <table className="sr-only">
            <caption>{tableCaption}</caption>
            <thead>
              <tr>
                <th scope="col">{xLabel}</th>
                {series.map((each) => (
                  <th key={each.key} scope="col">
                    {each.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.x}>
                  <th scope="row">{formatX(point.x)}</th>
                  {series.map((each) => {
                    const value = point[each.key];
                    return <td key={each.key}>{typeof value === "number" ? formatValue(value) : missingText}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
