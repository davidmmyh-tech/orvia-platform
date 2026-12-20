import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { shoppers } from "../../shared/order-test-fixtures";
import { ShoppersPage } from "./shoppers.page";

const BASE = "/v1/workspaces/w1/shoppers";
const show = () => renderWithApp(<ShoppersPage workspaceId="w1" />);

describe("ShoppersPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows rows loading, then a failure with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : ok(shoppers)) });
    show();
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(await screen.findByText(/We couldn't load your shoppers\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Test Shopper 1")).toBeInTheDocument();
  });

  it("tells a member who may see the shoppers", async () => {
    mockApi({ [`GET ${BASE}`]: () => apiError(403, "forbidden") });
    show();
    expect(await screen.findByText("Only the account's owner and admins see the shoppers.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("says no shoppers came yet", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok({ ...shoppers, items: [] }) });
    show();
    expect(await screen.findByText("No shoppers yet. They appear with their first order.")).toBeInTheDocument();
  });

  it("lists shoppers with their orders and what they spent", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(shoppers) });
    show();
    const line = (await screen.findByText("Test Shopper 1")).closest("tr")!;
    expect(within(line).getByText("+201000000001")).toBeInTheDocument();
    expect(within(line).getByText("3")).toBeInTheDocument();
    expect(within(line).getByText(/500\.00/)).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => ok(shoppers) });
    show();
    expect(await screen.findByText("Test Shopper 1")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
