import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { memberSales, sales } from "../../shared/order-test-fixtures";
import { StoreWeek } from "./store-week";

const SALES = "GET /v1/workspaces/w1/sales";
const COUNTS = "GET /v1/workspaces/w1/orders/counts";
const counts = (received: number) => ok({ received, oldestReceivedAt: null, approved: 0, shipped: 0 });
const show = () => renderWithRouter(<StoreWeek workspaceId="w1" status={<p>status line</p>} />, "/w/w1");

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

/** workspace-home.md, Your store */
describe("StoreWeek", () => {
  it("shows the last 7 days beside the 7 before, and what needs doing", async () => {
    const requests = mockApi({ [SALES]: () => ok(sales), [COUNTS]: () => counts(3) });
    await show();
    expect(await screen.findByRole("group", { name: "Sales" })).toHaveTextContent("Up 50%");
    expect(screen.getByRole("group", { name: "Orders" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Visits" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Average order" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "3 new orders to approve" })).toHaveAttribute("href", "/w/w1/orders");
    expect(screen.getByRole("link", { name: "1 out of stock" })).toHaveAttribute("href", "/w/w1/products");
    expect(screen.getByRole("link", { name: "2 running low" })).toBeInTheDocument();
    expect(screen.getByText("status line")).toBeInTheDocument();
    expect(new URL(requests.find((r) => r.url.includes("/sales"))!.url).searchParams.get("period")).toBe("7d");
  });

  it("leaves money out for a member", async () => {
    mockApi({ [SALES]: () => ok(memberSales), [COUNTS]: () => counts(0) });
    await show();
    expect(await screen.findByRole("group", { name: "Orders" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Sales" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Average order" })).not.toBeInTheDocument();
  });

  it("says when a week was quiet", async () => {
    const zero = { now: 0, before: 0 };
    mockApi({ [SALES]: () => ok({ ...sales, orders: { ...sales.orders, count: zero }, visits: { ...sales.visits, visits: zero } }), [COUNTS]: () => counts(0) });
    await show();
    expect(await screen.findByText(/No orders or visits in the last 7 days\./)).toBeInTheDocument();
  });

  it("leaves a store that is not set up to its status line, and says when the numbers failed", async () => {
    mockApi({ [SALES]: () => apiError(409, "store_not_set_up"), [COUNTS]: () => counts(0) });
    const first = await show();
    expect(await screen.findByText("status line")).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument(), { timeout: 5000 });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/did not load/)).not.toBeInTheDocument();
    first.unmount();

    mockApi({ [SALES]: () => apiError(500, "internal_error"), [COUNTS]: () => counts(0) });
    await show();
    expect(await screen.findByText(/Your store's numbers did not load\./, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
