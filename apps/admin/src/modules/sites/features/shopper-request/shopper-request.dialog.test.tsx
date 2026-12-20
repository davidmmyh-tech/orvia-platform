import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { StaffShopper } from "../../shared/sites.service";
import { ShopperRequestDialog } from "./shopper-request.dialog";

const BASE = "/v1/admin/stores/s1/shoppers";
const shopper: StaffShopper = { id: "p1", email: "shopper-1@example.test", createdAt: "2026-01-02T10:00:00.000Z", lastSignedInAt: "2026-01-05T10:00:00.000Z", addresses: 1, orders: 2 };

async function open() {
  renderWithApp(<ShopperRequestDialog storeId="s1" slug="test-store-1" />);
  fireEvent.click(screen.getByRole("button", { name: "Shopper request: test-store-1" }));
  return screen.findByRole("dialog", { name: "A shopper's request in test-store-1" });
}

describe("ShopperRequestDialog", () => {
  beforeEach(() => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:test"), revokeObjectURL: vi.fn() }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("finds a shopper by email, downloads their data, and deletes the account after asking", async () => {
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok(shopper),
      [`GET ${BASE}/p1/export`]: () => ok({ account: { email: shopper.email }, addresses: [], orders: [] }),
      [`DELETE ${BASE}/p1`]: () => ({ status: 204 }),
    });
    const dialog = await open();
    // No email: nothing is sent.
    fireEvent.click(within(dialog).getByRole("button", { name: "Find" }));
    expect(await within(dialog).findByText("Write the email the shopper gave.")).toBeInTheDocument();
    expect(requests).toHaveLength(0);

    fireEvent.change(within(dialog).getByLabelText("Shopper's email"), { target: { value: " shopper-1@example.test " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Find" }));
    expect(await within(dialog).findByText("Orders with this email")).toBeInTheDocument();
    expect(new URL(requests[0]!.url).searchParams.get("email")).toBe("shopper-1@example.test");

    fireEvent.click(within(dialog).getByRole("button", { name: "Download data" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent("Downloaded. Send the file to the shopper.");

    fireEvent.click(within(dialog).getByRole("button", { name: "Delete account…" }));
    expect(within(dialog).getByText(/Its orders stay with the store/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    expect(await within(dialog).findByText(/The account is deleted/)).toBeInTheDocument();
    expect(requests.filter((request) => !request.url.endsWith("/v1/csrf")).map((request) => request.method)).toEqual(["GET", "GET", "DELETE"]);
  });

  it("says when the store has no account with that email", async () => {
    mockApi({ [`GET ${BASE}`]: () => apiError(404, "not_found") });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText("Shopper's email"), { target: { value: "nobody@example.test" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Find" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent("No account with that email in this store.");
  });

  it("says a failure on the form, with what was typed kept", async () => {
    mockApi({ [`GET ${BASE}`]: () => apiError(500, "internal_error") });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText("Shopper's email"), { target: { value: "shopper-1@example.test" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Find" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Shopper's email")).toHaveValue("shopper-1@example.test");
  });
});
