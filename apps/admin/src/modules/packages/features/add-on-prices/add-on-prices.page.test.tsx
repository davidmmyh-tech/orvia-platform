import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { AddOnPricesPage } from "./add-on-prices.page";

const prices = {
  users: { egypt: 9_900, global: 300 },
  workspaces: { egypt: 19_900, global: null },
  aiCredits: { egypt: null, global: null },
};
const numbers = {
  sales: [{ feature: "workspaces", region: "egypt", purchases: 2, quantity: 3 }],
  totals: [{ currency: "EGP", amount: 59_700 }],
  days: ["2026-01-05"],
  credits: { credits_spent: [120], credits_refused: [4] },
  accountsAtZero: 1,
};
const state = (setting: object | null) => ({ setting, ...numbers });
const setting = {
  prices,
  creditPackSize: null,
  revision: 4,
  updatedAt: "2026-01-05T09:00:00.000Z",
  updatedBy: "Test Admin",
};

describe("AddOnPricesPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the prices and the numbers to watch", async () => {
    mockApi({ "GET /v1/admin/add-on-prices": () => ok(state(setting)) });
    renderWithApp(<AddOnPricesPage back={null} />);
    expect(await screen.findByRole("button", { name: "Edit Prices" })).toBeInTheDocument();
    expect(screen.getAllByText(/Global \(USD\): Not sold/)).toHaveLength(2);
    expect(screen.getByRole("group", { name: "AI credits spent, 30 days" })).toHaveTextContent("120");
    expect(screen.getByRole("group", { name: "Accounts with no AI credits left" })).toHaveTextContent("1");
    expect(screen.getByRole("rowheader", { name: "One extra workspace" })).toBeInTheDocument();
  });

  it("a priced pack needs its size; saves amounts in the smallest unit with the revision read", async () => {
    const requests = mockApi({
      "GET /v1/admin/add-on-prices": () => ok(state(setting)),
      "PUT /v1/admin/add-on-prices": () => ok(state(setting)),
    });
    renderWithApp(<AddOnPricesPage back={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Prices" }));
    fireEvent.change(screen.getAllByLabelText("Egypt (EGP)")[2]!, { target: { value: "49.50" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("A pack with a price needs its size.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Credits in a pack"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      revision: 4,
      prices: { ...prices, aiCredits: { egypt: 4_950, global: null } },
      creditPackSize: 500,
    });
  });
});
