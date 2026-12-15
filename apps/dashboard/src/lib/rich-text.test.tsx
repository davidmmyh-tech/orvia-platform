import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RichText } from "./rich-text";

describe("RichText", () => {
  it("shows a table a model wrote as a table, with its headings and cells", () => {
    render(<RichText>{"## Week 1\n\n| Day | Channel | Time |\n| --- | --- | --- |\n| 1 | Instagram | 18:30 |\n| 3 | Facebook | 09:00 |\n\nDone."}</RichText>);
    expect(screen.getByRole("heading", { level: 2, name: "Week 1" })).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Day", "Channel", "Time"]);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByRole("cell", { name: "Instagram" })).toBeInTheDocument();
    expect(screen.queryByText(/\| ---/)).not.toBeInTheDocument();
  });
});
