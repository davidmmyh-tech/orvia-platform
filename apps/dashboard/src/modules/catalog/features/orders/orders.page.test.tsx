import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { counts, row } from "../../shared/order-test-fixtures";
import { OrdersPage } from "./orders.page";

const BASE = "/v1/workspaces/w1/orders";
const page = (items: unknown[], nextCursor: string | null = null) => ok({ items, nextCursor, counts });
const show = () => renderWithApp(<OrdersPage workspaceId="w1" orderLink={(id, label) => <a href={`/orders/${id}`}>{label}</a>} websiteLink={(label) => <a href="/website">{label}</a>} onTyped={vi.fn()} />);

describe("OrdersPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows rows loading, then a failure with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : page([row])), [`GET ${BASE}/counts`]: () => ok(counts) });
    show();
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(await screen.findByText(/We couldn't load your orders\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "TEST-1001" })).toBeInTheDocument();
  });

  it("says what to do first when the store has no address", async () => {
    mockApi({ [`GET ${BASE}`]: () => apiError(409, "store_not_set_up"), [`GET ${BASE}/counts`]: () => apiError(409, "store_not_set_up") });
    show();
    expect(await screen.findByRole("link", { name: "Set up your website" })).toHaveAttribute("href", "/website");
  });

  it("says no orders came yet", async () => {
    mockApi({ [`GET ${BASE}`]: () => page([]), [`GET ${BASE}/counts`]: () => ok({ received: 0, oldestReceivedAt: null, approved: 0, shipped: 0 }) });
    show();
    expect(await screen.findByText("No orders yet. They appear here as soon as a shopper places one.")).toBeInTheDocument();
    expect(screen.getAllByText("Nothing waiting").length).toBe(1);
  });

  it("lists orders with what waits, finds by words and offers to clear a search that matches nothing", async () => {
    const requests = mockApi({ [`GET ${BASE}`]: (request) => (new URL(request.url).searchParams.get("q") ? page([]) : page([row], "next-1")), [`GET ${BASE}/counts`]: () => ok(counts) });
    show();
    const line = (await screen.findByRole("link", { name: "TEST-1001" })).closest("tr")!;
    expect(within(line).getByText("Test Shopper 1")).toBeInTheDocument();
    expect(within(line).getByText("Received")).toBeInTheDocument();
    expect(within(line).getByText("Unpaid")).toBeInTheDocument();
    expect(screen.getByText("To approve").closest("div")!.parentElement).toHaveTextContent("2");
    expect(screen.getByRole("button", { name: "Load more" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Find an order"), { target: { value: "nobody" } });
    expect(await screen.findByText("No order matches.", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(requests.some((request) => new URL(request.url).searchParams.get("q") === "nobody")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Show all orders" }));
    expect(await screen.findByRole("link", { name: "TEST-1001" }, { timeout: 3000 })).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => page([row]), [`GET ${BASE}/counts`]: () => ok(counts) });
    show();
    expect(await screen.findByRole("link", { name: "TEST-1001" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "الطلبات" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
