import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { memberSales, sales } from "../../shared/order-test-fixtures";
import { SalesPage } from "./sales.page";

const BASE = "/v1/workspaces/w1/sales";
const show = () => renderWithApp(<SalesPage workspaceId="w1" />);

describe("SalesPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : ok(sales)) });
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading your numbers…");
    expect(await screen.findByText(/We couldn't load your numbers\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Money" })).toBeInTheDocument();
  });

  it("says when there is nothing to show yet", async () => {
    const zero = { now: 0, before: 0 };
    mockApi({ [`GET ${BASE}`]: () => ok({ ...sales, orders: { ...sales.orders, count: zero }, visits: { ...sales.visits, visits: zero } }) });
    show();
    expect(await screen.findByText("Nothing to show for this period yet. Numbers appear with your first visits and orders.")).toBeInTheDocument();
  });

  it("shows each number beside the period before", async () => {
    const requests = mockApi({ [`GET ${BASE}`]: () => ok(sales) });
    show();
    expect(await screen.findByRole("heading", { name: "Money" })).toBeInTheDocument();
    expect(screen.getByText("Up 50%")).toBeInTheDocument();
    expect(screen.getByText("1 items had no cost and are left out.")).toBeInTheDocument();
    expect(screen.getByText("Added to a cart").closest("li")).toHaveTextContent("12");
    expect(screen.getByText("Carts left now, untouched for a day").closest("li")).toHaveTextContent("3");
    expect(new URL(requests[0]!.url).searchParams.get("period")).toBe("30d");
  });

  it("leaves money out for a member, and says who sees it", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(memberSales) });
    show();
    expect(await screen.findByText("Money numbers are shown to the account's owner and admins.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Money" })).not.toBeInTheDocument();
    expect(screen.queryByText("Stock at today's prices")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Orders" })).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => ok(sales) });
    show();
    expect(await screen.findByRole("heading", { name: "المبيعات", level: 1 })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
