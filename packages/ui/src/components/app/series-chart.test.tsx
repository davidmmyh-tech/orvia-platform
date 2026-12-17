import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithI18n } from "../../test/render";
import { SeriesChart } from "./series-chart";

const words = { emptyText: "Nothing to draw", tableCaption: "Reach: the numbers", missingText: "Not given" };
const chart = (points: ({ x: string } & Record<string, number | string | null>)[], kind: "line" | "stacked" = "line") => (
  <SeriesChart
    title="Reach"
    note="By day"
    kind={kind}
    points={points}
    series={[
      { key: "reach", label: "Reach" },
      { key: "views", label: "Views" },
    ]}
    xLabel="Day"
    formatX={(x) => `day ${x}`}
    formatY={(value) => `${String(value)}`}
    formatValue={(value) => `${String(value)} people`}
    {...words}
  />
);

describe("SeriesChart", () => {
  it("is a named card whose numbers are also a table for screen readers; the drawing is hidden from them", () => {
    const { container } = renderWithI18n(chart([{ x: "1", reach: 10, views: null }, { x: "2", reach: 14, views: 3 }]));
    const card = screen.getByRole("region", { name: "Reach" });
    expect(within(card).getByRole("heading", { level: 3, name: "Reach" })).toBeInTheDocument();
    expect(within(card).getByText("By day")).toBeInTheDocument();

    const table = within(card).getByRole("table", { name: "Reach: the numbers" });
    expect(table).toHaveClass("sr-only");
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Day", "Reach", "Views"]);
    const rows = within(table).getAllByRole("row").slice(1);
    // A number that is not given is said so, never written as 0.
    expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent))).toEqual([["10 people", "Not given"], ["14 people", "3 people"]]);
    expect(within(rows[0]!).getByRole("rowheader")).toHaveTextContent("day 1");
    expect(container.querySelector("[data-slot=chart]")).toHaveAttribute("aria-hidden", "true");
    // The card is positioned, so the hidden table stays inside it.
    expect(card).toHaveClass("relative");
  });

  it("takes its series colours from the chart tokens, in order", () => {
    const { container } = renderWithI18n(chart([{ x: "1", reach: 10, views: 2 }], "stacked"));
    const style = container.querySelector("style")!.innerHTML;
    expect(style).toContain("--color-reach: var(--color-chart-1)");
    expect(style).toContain("--color-views: var(--color-chart-2)");
    expect(style).not.toMatch(/#[0-9a-f]{3,6}/i);
  });

  it("says there is nothing to draw, in the chart's place, when no point holds a number", () => {
    const { container } = renderWithI18n(chart([{ x: "1", reach: null, views: null }]));
    expect(screen.getByText("Nothing to draw")).toHaveClass("h-64");
    expect(container.querySelector("[data-slot=chart]")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    renderWithI18n(chart([]));
    expect(screen.getAllByText("Nothing to draw")).toHaveLength(2);
  });
});
