import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { formatTime } from "../../shared/monitoring-format";

/**
 * One series over time (dataviz skill): a 2px line in the brand blue, hairline gridlines, a
 * dashed limit line that names its value, the newest value at the line's end, and a crosshair
 * with a tooltip on hover and on the arrow keys. Gaps (null) break the line. Time runs left to
 * right in both languages, as numbers do. The table view lives beside the chart.
 */

export type ChartPoint = { at: string; value: number | null };

/** The index of the newest point with a value, or -1. */
export function lastValueIndex(points: ChartPoint[]): number {
  for (let i = points.length - 1; i >= 0; i -= 1) if (points[i]!.value !== null) return i;
  return -1;
}

type Props = {
  label: string;
  points: ChartPoint[];
  format: (value: number) => string;
  /** The alert limit, drawn as a dashed line. */
  limit?: { value: number; label: string };
  /** The top of the scale at least (100 for percents). */
  minMax?: number;
};

const HEIGHT = 140;
const PAD = { top: 12, right: 56, bottom: 20, left: 8 };

/** A round top for the scale: 1, 2, 2.5 or 5 times a power of ten. */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= value)!;
  return step * power;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(240, entry!.contentRect.width)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export function LineChart({ label, points, format, limit, minMax = 0 }: Props) {
  const locale = "en";
  const { ref, width } = useWidth();
  const [active, setActive] = useState<number | null>(null);

  const values = points
    .map((point) => point.value)
    .filter((value): value is number => value !== null);
  const max = niceMax(Math.max(minMax, limit ? limit.value * 1.1 : 0, ...values));
  const plotWidth = width - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) =>
    PAD.left + (points.length <= 1 ? plotWidth : (index / (points.length - 1)) * plotWidth);
  const y = (value: number) => PAD.top + plotHeight - (Math.min(value, max) / max) * plotHeight;

  // One path per unbroken run of values.
  const path = useMemo(() => {
    let d = "";
    let drawing = false;
    points.forEach((point, index) => {
      if (point.value === null) {
        drawing = false;
        return;
      }
      d += `${drawing ? "L" : "M"}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`;
      drawing = true;
    });
    return d;
    // x and y follow width and max.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, width, max]);

  const lastIndex = lastValueIndex(points);
  const last = lastIndex === -1 ? null : points[lastIndex]!;
  const shown = active !== null ? points[active] : undefined;

  const pick = (clientX: number, element: Element) => {
    if (points.length === 0) return;
    const box = element.getBoundingClientRect();
    const ratio = (clientX - box.left - PAD.left) / plotWidth;
    setActive(Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (points.length === 0) return;
    const current = active ?? points.length - 1;
    const moves: Record<string, number> = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      Home: 0,
      End: points.length - 1,
    };
    if (event.key === "Escape") return setActive(null);
    if (!(event.key in moves)) return;
    event.preventDefault();
    setActive(Math.max(0, Math.min(points.length - 1, moves[event.key]!)));
  };

  const summary = last ? `${label}: now ${format(last.value!)}` : `${label}: no data yet`;

  return (
    <div ref={ref} dir="ltr" className="relative">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={summary}
        tabIndex={0}
        className="block rounded-md outline-none focus-visible:outline-2 focus-visible:outline-primary"
        onPointerMove={(event) => pick(event.clientX, event.currentTarget)}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
      >
        {/* Hairline gridlines at 0, half and the top: recessive, solid. */}
        {[0, 0.5, 1].map((share) => (
          <g key={share}>
            <line
              x1={PAD.left}
              x2={PAD.left + plotWidth}
              y1={y(max * share)}
              y2={y(max * share)}
              className="stroke-border"
              strokeWidth={1}
            />
            <text
              x={PAD.left + plotWidth + 6}
              y={y(max * share) + 4}
              className="fill-muted-foreground text-[11px]"
            >
              {format(max * share)}
            </text>
          </g>
        ))}
        {limit && limit.value <= max && (
          <g>
            <line
              x1={PAD.left}
              x2={PAD.left + plotWidth}
              y1={y(limit.value)}
              y2={y(limit.value)}
              className="stroke-muted-foreground"
              strokeWidth={1.5}
              strokeDasharray="6 4"
            />
            <text
              x={PAD.left + 4}
              y={y(limit.value) - 5}
              className="fill-muted-foreground text-[11px] font-medium"
            >
              {limit.label}
            </text>
          </g>
        )}
        <path
          d={path}
          fill="none"
          className="stroke-primary"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {last && !shown && (
          <circle
            cx={x(lastIndex)}
            cy={y(last.value!)}
            r={4}
            className="fill-primary stroke-card"
            strokeWidth={2}
          />
        )}
        {shown && active !== null && (
          <g>
            <line
              x1={x(active)}
              x2={x(active)}
              y1={PAD.top}
              y2={PAD.top + plotHeight}
              className="stroke-muted-foreground"
              strokeWidth={1}
            />
            {shown.value !== null && (
              <circle
                cx={x(active)}
                cy={y(shown.value)}
                r={4}
                className="fill-primary stroke-card"
                strokeWidth={2}
              />
            )}
          </g>
        )}
        {points.length > 0 && (
          <>
            <text x={PAD.left} y={HEIGHT - 4} className="fill-muted-foreground text-[11px]">
              {formatTime(points[0]!.at, locale, false)}
            </text>
            <text
              x={PAD.left + plotWidth}
              y={HEIGHT - 4}
              textAnchor="end"
              className="fill-muted-foreground text-[11px]"
            >
              {formatTime(points[points.length - 1]!.at, locale, false)}
            </text>
          </>
        )}
      </svg>
      {shown && active !== null && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: Math.min(Math.max(x(active), 60), width - 60) }}
        >
          <div className="text-sm font-semibold text-foreground">
            {shown.value === null ? "No data" : format(shown.value)}
          </div>
          <div className="text-muted-foreground">{formatTime(shown.at, locale)}</div>
        </div>
      )}
    </div>
  );
}
