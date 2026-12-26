import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { CheckoutSettings, ShippingWay } from "../../shared/catalog.service";
import { catalog, text } from "../../shared/test-fixtures";
import { ShippingPage } from "./shipping.page";

const BASE = "/v1/workspaces/w1/catalog";
const settings: CheckoutSettings = { country: "EG", currency: "EGP", minorUnits: 2, ways: [], orderChatPhone: null, orderChatDefault: null, canManage: true };
const courier: ShippingWay = { id: "w1", kind: "delivery", name: text("Courier", "مندوب"), price: 5000, freeOver: 50000, zones: [], deliveryTime: text("2 to 4 days", "من يومين إلى ٤ أيام"), pickupAddress: null };
const show = () => renderWithApp(<ShippingPage workspaceId="w1" back={(label) => <a href="/products">{label}</a>} websiteLink={(label) => <a href="/website">{label}</a>} />);
const part = (name: string) => within(screen.getByRole("region", { name }));

describe("ShippingPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again, and what to do first with no address", async () => {
    let reply = () => apiError(500, "internal_error");
    mockApi({ [`GET ${BASE}/shipping`]: () => reply(), [`GET ${BASE}`]: () => ok(catalog) });
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading your shipping…");
    expect(await screen.findByText(/We couldn't load your shipping\./, {}, { timeout: 5000 })).toBeInTheDocument();
    reply = () => apiError(409, "store_not_set_up");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Set up your website" })).toBeInTheDocument();
  });

  it("says orders go to the business's WhatsApp number while the store has none of its own", async () => {
    mockApi({ [`GET ${BASE}/shipping`]: () => ok({ ...settings, orderChatDefault: "+201112223334" }), [`GET ${BASE}`]: () => ok(catalog) });
    show();
    const chat = part(await screen.findByRole("heading", { name: "Orders through chat" }).then(() => "Orders through chat"));
    expect(chat.getByText("+201112223334")).toBeInTheDocument();
    expect(chat.getByText(/Your business's WhatsApp number, from your business details\./)).toBeInTheDocument();
    expect(chat.queryByText("None")).not.toBeInTheDocument();
  });

  it("says a store with no way takes no orders, and offers a way at once: there is no currency to choose", async () => {
    mockApi({ [`GET ${BASE}/shipping`]: () => ok(settings), [`GET ${BASE}`]: () => ok(catalog) });
    show();
    expect(await screen.findByText(/Your store takes no orders until it has a way to reach shoppers\./)).toBeInTheDocument();
    expect(part("Ways to get an order").getByText("No ways yet.")).toBeInTheDocument();
    expect(part("Ways to get an order").getByRole("button", { name: "Add a delivery" })).toBeEnabled();
  });

  it("adds a delivery to some governorates, checking it first, and sends the whole list", async () => {
    let shown = settings;
    const requests = mockApi({
      [`GET ${BASE}/shipping`]: () => ok(shown),
      [`GET ${BASE}`]: () => ok(catalog),
      [`PUT ${BASE}/shipping`]: async (request) => {
        const { ways } = (await request.json()) as { ways: Array<Omit<ShippingWay, "id">> };
        return ok((shown = { ...shown, ways: ways.map((way, at) => ({ ...way, id: `w${String(at + 1)}` })) }));
      },
    });
    show();
    const ways = part(await screen.findByRole("heading", { name: "Ways to get an order" }).then(() => "Ways to get an order"));
    fireEvent.click(ways.getByRole("button", { name: "Add a delivery" }));
    const dialog = within(await screen.findByRole("dialog", { name: "New delivery" }));
    fireEvent.click(dialog.getByLabelText("Everywhere in the country"));
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await dialog.findByText("Choose at least one place, or deliver everywhere.")).toBeInTheDocument();
    expect(dialog.getByText("Fill this in.")).toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText("Name in English"), { target: { value: "Cairo courier" } });
    fireEvent.change(dialog.getByLabelText("Price"), { target: { value: "30" } });
    fireEvent.click(dialog.getByLabelText("Cairo"));
    fireEvent.click(dialog.getByLabelText("Giza"));
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await ways.findByText("Cairo courier")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(ways.getByText("Cairo, Giza")).toBeInTheDocument();
    const put = requests.find((request) => request.method === "PUT")!;
    expect(await put.json()).toEqual({ ways: [{ kind: "delivery", name: text("Cairo courier"), price: 3000, freeOver: null, zones: ["CAI", "GIZ"], deliveryTime: text("") }] });
  });

  it("adds a pick-up and removes a way, saving the list each time", async () => {
    let shown: CheckoutSettings = { ...settings, ways: [courier] };
    const sent: unknown[] = [];
    mockApi({
      [`GET ${BASE}/shipping`]: () => ok(shown),
      [`GET ${BASE}`]: () => ok(catalog),
      [`PUT ${BASE}/shipping`]: async (request) => {
        const { ways } = (await request.json()) as { ways: ShippingWay[] };
        sent.push(ways.map((way) => way.id ?? way.kind));
        return ok((shown = { ...shown, ways: ways.map((way) => ({ ...way, id: way.id ?? "w2" })) }));
      },
    });
    show();
    const ways = part(await screen.findByRole("heading", { name: "Ways to get an order" }).then(() => "Ways to get an order"));
    expect(ways.getByText(/free over/)).toHaveTextContent("EGP");
    fireEvent.click(ways.getByRole("button", { name: "Add a pick-up" }));
    const dialog = within(await screen.findByRole("dialog", { name: "New pick-up" }));
    fireEvent.change(dialog.getByLabelText("Name in English"), { target: { value: "Pick up" } });
    fireEvent.change(dialog.getByLabelText("Price"), { target: { value: "0" } });
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await dialog.findByText("Fill this in.")).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText("Pick-up address in English"), { target: { value: "Test shop, 1 Test Street" } });
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await ways.findByText("Test shop, 1 Test Street")).toBeInTheDocument();
    expect(ways.getByText("Free")).toBeInTheDocument();
    fireEvent.click(ways.getByRole("button", { name: "Remove Courier" }));
    expect(await ways.findByText("Pick up")).toBeInTheDocument();
    await vi.waitFor(() => expect(ways.queryByText("Courier")).not.toBeInTheDocument());
    expect(sent).toEqual([["w1", "pickup"], ["w2"]]);
  });

  it("saves the number for orders through chat, with the API's refusal under it", async () => {
    let shown = settings;
    mockApi({
      [`GET ${BASE}/shipping`]: () => ok(shown),
      [`GET ${BASE}`]: () => ok(catalog),
      [`PUT ${BASE}/shipping/order-chat`]: async (request) => {
        const { phone } = (await request.json()) as { phone: string | null };
        if (phone === "0105 555 5555") return { status: 400, body: { errorCode: "validation_failed", message: "validation_failed", requestId: "test-request-1", details: [{ field: "phone", rule: "invalid" }] } };
        return ok((shown = { ...shown, orderChatPhone: "+201000000001" }));
      },
    });
    show();
    const chat = part(await screen.findByRole("heading", { name: "Orders through chat" }).then(() => "Orders through chat"));
    expect(chat.getByText("None")).toBeInTheDocument();
    fireEvent.click(chat.getByRole("button", { name: "Edit" }));
    fireEvent.change(chat.getByLabelText("Number"), { target: { value: "12345" } });
    fireEvent.click(chat.getByRole("button", { name: "Done" }));
    expect(await chat.findByText("Enter a mobile number your store's country uses.")).toBeInTheDocument();
    fireEvent.change(chat.getByLabelText("Number"), { target: { value: "0105 555 5555" } });
    fireEvent.click(chat.getByRole("button", { name: "Done" }));
    expect(await chat.findByText("Enter a mobile number your store's country uses.")).toBeInTheDocument();
    fireEvent.change(chat.getByLabelText("Number"), { target: { value: "0100 000 0001" } });
    fireEvent.click(chat.getByRole("button", { name: "Done" }));
    expect(await chat.findByText("+201000000001")).toBeInTheDocument();
  });

  it("shows a member the ways without offering to change them", async () => {
    mockApi({ [`GET ${BASE}/shipping`]: () => ok({ ...settings, ways: [courier], canManage: false }), [`GET ${BASE}`]: () => ok({ ...catalog, canManage: false }) });
    show();
    const ways = part(await screen.findByRole("heading", { name: "Ways to get an order" }).then(() => "Ways to get an order"));
    expect(ways.getByText("Courier")).toBeInTheDocument();
    expect(ways.queryByRole("button", { name: "Add a delivery" })).not.toBeInTheDocument();
    expect(ways.queryByRole("button", { name: "Edit Courier" })).not.toBeInTheDocument();
    expect(part("Orders through chat").queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.getByText("The account's owner or an admin changes these.")).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}/shipping`]: () => ok({ ...settings, ways: [{ ...courier, zones: ["CAI"] }] }), [`GET ${BASE}`]: () => ok(catalog) });
    show();
    expect(await screen.findByText("مندوب")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "الشحن والطلبات" })).toBeInTheDocument();
    expect(screen.getByText("القاهرة")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
