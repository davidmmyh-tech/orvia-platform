import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { order } from "../../shared/order-test-fixtures";
import { OrderPage } from "./order.page";

const BASE = "/v1/workspaces/w1/orders/o1";
const SHIPPING = "/v1/workspaces/w1/catalog/shipping";
const settings = ok({ country: "EG", currency: "EGP", minorUnits: 2, ways: [], orderChatPhone: null, canManage: true });
const show = () => renderWithApp(<OrderPage workspaceId="w1" orderId="o1" back={(label) => <a href="/orders">{label}</a>} />);

describe("OrderPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : ok(order)), [`GET ${SHIPPING}`]: () => settings });
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading the order…");
    expect(await screen.findByText(/We couldn't load this order\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "TEST-1001" })).toBeInTheDocument();
  });

  it("says an order that isn't there is not found, with the way back", async () => {
    mockApi({ [`GET ${BASE}`]: () => apiError(404, "not_found"), [`GET ${SHIPPING}`]: () => settings });
    show();
    expect(await screen.findByText("This order doesn't exist, or it isn't in this store.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All orders" })).toHaveAttribute("href", "/orders");
  });

  it("shows the order with its cost for those who see it, and approves it", async () => {
    let current = order;
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok(current),
      [`GET ${SHIPPING}`]: () => settings,
      [`POST ${BASE}/move`]: () => {
        current = { ...order, status: "approved", next: ["shipped", "cancelled"] };
        return { status: 204 };
      },
    });
    show();
    expect(await screen.findByRole("heading", { name: "TEST-1001" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Cost" })).toBeInTheDocument();
    // On the page and on the packing sheet, which prints alone and carries no price.
    expect(screen.getAllByText("1 Test Street, Test Area, Test Governorate")).toHaveLength(2);
    const sheet = document.querySelector("[data-print-sheet]")!;
    expect(within(sheet as HTMLElement).getByText("Test product 1")).toBeInTheDocument();
    expect(sheet.textContent).not.toMatch(/120\.50|241\.00/);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("button", { name: "Mark shipped" })).toBeInTheDocument();
    const move = requests.find((request) => request.method === "POST")!;
    expect(await move.json()).toEqual({ to: "approved" });
  });

  it("shows the discount the order was placed with as a line of its own", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok({ ...order, discount: { kind: "code", code: "SAVE10", name: { en: "", ar: "" }, amount: 2410 } }), [`GET ${SHIPPING}`]: () => settings });
    show();
    expect(await screen.findByText("Discount · SAVE10")).toBeInTheDocument();
    expect(screen.getByText(/-.*24\.10/)).toBeInTheDocument();
  });

  it("hides the cost from a member", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok({ ...order, lines: order.lines.map((line) => ({ ...line, unitCost: null })) }), [`GET ${SHIPPING}`]: () => settings });
    show();
    expect(await screen.findByRole("heading", { name: "TEST-1001" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Cost" })).not.toBeInTheDocument();
  });

  it("asks for the courier when shipping, and says a refused move", async () => {
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok({ ...order, status: "approved", next: ["shipped", "cancelled"] }),
      [`GET ${SHIPPING}`]: () => settings,
      [`POST ${BASE}/move`]: () => apiError(409, "order_move_not_allowed"),
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Mark shipped" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Courier"), { target: { value: "Test Courier" } });
    fireEvent.change(within(dialog).getByLabelText("Tracking number"), { target: { value: "TRK-1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark shipped" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    const move = requests.find((request) => request.method === "POST")!;
    expect(await move.json()).toEqual({ to: "shipped", courier: "Test Courier", trackingNumber: "TRK-1" });
  });

  it("asks whether stock comes back when an order is returned", async () => {
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok({ ...order, status: "shipped", next: ["delivered", "refused_at_delivery", "returned"], editable: false }),
      [`GET ${SHIPPING}`]: () => settings,
      [`POST ${BASE}/move`]: () => ({ status: 204 }),
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Mark returned" }));
    fireEvent.click(await screen.findByRole("button", { name: "No, keep them out" }));
    await waitFor(() => expect(requests.some((request) => request.method === "POST")).toBe(true));
    expect(await requests.find((request) => request.method === "POST")!.json()).toEqual({ to: "returned", restock: false });
  });

  it("saves the store's note", async () => {
    const requests = mockApi({ [`GET ${BASE}`]: () => ok(order), [`GET ${SHIPPING}`]: () => settings, [`PUT ${BASE}/note`]: () => ({ status: 204 }) });
    show();
    fireEvent.change(await screen.findByLabelText("Your note"), { target: { value: "Call before" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(requests.some((request) => request.method === "PUT")).toBe(true));
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({ note: "Call before" });
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => ok(order), [`GET ${SHIPPING}`]: () => settings });
    show();
    expect(await screen.findByRole("heading", { name: "TEST-1001" })).toBeInTheDocument();
    expect(screen.getAllByText("منتج تجريبي 1")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "وافق" })).toBeInTheDocument();
  });
});
