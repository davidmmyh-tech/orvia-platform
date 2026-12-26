import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { AddOnPricesPage } from "./add-on-prices.page";

const prices = { users: 9_900, aiCredits: null };
const numbers = {
  sales: [{ feature: "workspaces", purchases: 2, quantity: 3 }],
  totals: [{ currency: "EGP", amount: 59_700 }],
  days: ["2026-01-05"],
  credits: { credits_spent: [120], credits_refused: [4] },
  accountsAtZero: 1,
  lines: {
    workspaces: { paid: 4, stopping: 1 },
    websites: { paid: 0, stopping: 0 },
    aiCredits: { paid: 7, stopping: 0 },
    lockedWorkspaces: 2,
  },
  undercuts: [] as object[],
};
const state = (setting: object | null) => ({ setting, ...numbers });
const linePrices = { workspaces: 19_900, websites: null, aiCredits: null };
const setting = {
  prices,
  linePrices,
  creditPackSize: null,
  creditBlockSize: null,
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
    // The credit pack, the website line and the credit block are not sold; the workspace line has its price.
    expect(screen.getAllByText("Not sold")).toHaveLength(3);
    expect(screen.getByRole("group", { name: "Credit blocks paid for" })).toHaveTextContent("7");
    expect(screen.queryByText("Extra credits undercut a bigger package")).not.toBeInTheDocument();
    expect(screen.getByText(/One extra workspace, a month/)).toBeInTheDocument();
    expect(screen.getByText(/^EGP\s?199$/)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "AI credits spent, 30 days" })).toHaveTextContent("120");
    expect(screen.getByRole("group", { name: "Accounts with no AI credits left" })).toHaveTextContent("1");
    expect(screen.getByRole("rowheader", { name: "One extra workspace (sold before lines)" })).toBeInTheDocument();
  });

  it("warns when a package with credit blocks costs less than the next one up, and still lets prices be edited", async () => {
    const undercuts = [{ package: { en: "Starter", ar: "البداية" }, next: { en: "Team", ar: "الفريق" }, period: "month_1", blocks: 2, amount: 54_700, nextAmount: 69_900 }];
    mockApi({ "GET /v1/admin/add-on-prices": () => ok({ ...state(setting), undercuts }) });
    renderWithApp(<AddOnPricesPage back={null} />);
    expect(await screen.findByText("Extra credits undercut a bigger package")).toBeInTheDocument();
    expect(screen.getByText(/^Starter with 2 blocks costs EGP\s?547 for a month; Team, with no more credits, costs EGP\s?699\.$/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Prices" })).toBeEnabled();
  });

  it("a priced block needs its size, and both are saved", async () => {
    const requests = mockApi({ "GET /v1/admin/add-on-prices": () => ok(state(setting)), "PUT /v1/admin/add-on-prices": () => ok(state(setting)) });
    renderWithApp(<AddOnPricesPage back={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Prices" }));
    fireEvent.change(screen.getByLabelText("One block of extra credits, a month (EGP)"), { target: { value: "99" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("A block with a price needs its size.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "PUT")).toBe(false);
    fireEvent.change(screen.getByLabelText("Credits a month in a block"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toMatchObject({ linePrices: { ...linePrices, aiCredits: 9_900 }, creditBlockSize: 500 });
  });

  it("a priced pack needs its size; saves amounts in the smallest unit with the revision read", async () => {
    const requests = mockApi({
      "GET /v1/admin/add-on-prices": () => ok(state(setting)),
      "PUT /v1/admin/add-on-prices": () => ok(state(setting)),
    });
    renderWithApp(<AddOnPricesPage back={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Prices" }));
    fireEvent.change(screen.getByLabelText("One AI credit pack, once (EGP)"), { target: { value: "49.50" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("A pack with a price needs its size.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Credits in a pack"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("One workspace's website, a month (EGP)"), { target: { value: "29.90" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      revision: 4,
      prices: { ...prices, aiCredits: 4_950 },
      creditPackSize: 500,
      linePrices: { ...linePrices, websites: 2_990 },
      creditBlockSize: null,
    });
  });
});
