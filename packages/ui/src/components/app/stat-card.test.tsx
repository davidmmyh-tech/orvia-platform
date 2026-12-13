import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatCard } from "./stat-card";

describe("StatCard", () => {
  it("is a group named by its label, with the value, hint and badge in it", () => {
    render(<StatCard label="Trials running" value="4" hint="Last 30 days" badge={<span>Watch</span>} />);
    const card = screen.getByRole("group", { name: "Trials running" });
    expect(within(card).getByText("4")).toHaveClass("font-display", "tabular-nums");
    expect(within(card).getByText("Last 30 days")).toBeInTheDocument();
    expect(within(card).getByText("Watch")).toBeInTheDocument();
  });

  it("leaves the hint out when there is none", () => {
    render(<StatCard label="Accounts" value={12} />);
    expect(screen.getByRole("group", { name: "Accounts" }).children).toHaveLength(2);
  });
});
