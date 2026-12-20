import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { ConnectedGateway, OfferedGateway, PaymentSettings } from "../../shared/catalog.service";
import { PaymentsPage } from "./payments.page";

const PATH = "/v1/workspaces/w1/catalog/payments";
const simulator: OfferedGateway = { name: "simulated", simulated: true, keyFields: [{ name: "secretKey", secret: true }] };
const open: PaymentSettings = { open: true, gateways: [simulator], connected: null };
const connected: ConnectedGateway = { gateway: "simulated", simulated: true, shown: {}, state: "working", connectedAt: "2026-12-20T10:00:00.000Z", checkedAt: "2026-12-20T10:00:00.000Z", stoppedAt: null };
const show = () => renderWithApp(<PaymentsPage workspaceId="w1" back={(label) => <a href="/products">{label}</a>} websiteLink={(label) => <a href="/website">{label}</a>} />);

describe("PaymentsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again", async () => {
    let reply = () => apiError(500, "internal_error");
    mockApi({ [`GET ${PATH}`]: () => reply() });
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading your payment settings…");
    expect(await screen.findByText(/We couldn't load your payment settings\./, {}, { timeout: 5000 })).toBeInTheDocument();
    reply = () => ok(open);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: "Connect your payment account" })).toBeInTheDocument();
  });

  it("tells a member who connects the payment account", async () => {
    mockApi({ [`GET ${PATH}`]: () => apiError(403, "forbidden") });
    show();
    expect(await screen.findByText("Only the account's owner and admins connect a payment account.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("says paying online isn't open, with nothing to connect", async () => {
    mockApi({ [`GET ${PATH}`]: () => ok({ open: false, gateways: [], connected: null }) });
    show();
    expect(await screen.findByText("Paying online isn't open yet. Shoppers pay in cash.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect" })).not.toBeInTheDocument();
  });

  it("asks for the key, shows the gateway's refusal on the form, then shows the account connected", async () => {
    let reply = () => apiError(400, "store_gateway_keys_refused");
    const requests = mockApi({ [`GET ${PATH}`]: () => ok(open), [`PUT ${PATH}`]: () => reply() });
    show();
    const form = within(await screen.findByRole("region", { name: "Connect your payment account" }));
    expect(form.getByText("Test")).toBeInTheDocument();
    fireEvent.click(form.getByRole("button", { name: "Connect" }));
    expect(await form.findByText("Fill this in.")).toBeInTheDocument();

    fireEvent.change(form.getByLabelText("Secret key"), { target: { value: " sim_sk_wrong " } });
    fireEvent.click(form.getByRole("button", { name: "Connect" }));
    expect(await form.findByRole("alert")).toBeInTheDocument();
    expect(form.getByLabelText("Secret key")).toHaveValue(" sim_sk_wrong ");
    const sent = requests.filter((request) => request.method === "PUT").at(-1)!;
    expect(await sent.json()).toEqual({ gateway: "simulated", keys: { secretKey: "sim_sk_wrong" } });

    reply = () => ok({ ...open, connected });
    fireEvent.change(form.getByLabelText("Secret key"), { target: { value: "sim_sk_right" } });
    fireEvent.click(form.getByRole("button", { name: "Connect" }));
    const account = within(await screen.findByRole("region", { name: "Your payment account" }));
    expect(account.getByText("Working")).toBeInTheDocument();
    // The key is never shown back.
    expect(screen.queryByDisplayValue("sim_sk_right")).not.toBeInTheDocument();
  });

  it("says a stopped account takes no payments, and disconnects it after asking", async () => {
    let settings: PaymentSettings = { ...open, connected: { ...connected, state: "stopped", stoppedAt: "2026-12-20T12:00:00.000Z" } };
    const requests = mockApi({
      [`GET ${PATH}`]: () => ok(settings),
      [`DELETE ${PATH}`]: () => {
        settings = open;
        return { status: 204 };
      },
    });
    show();
    const account = within(await screen.findByRole("region", { name: "Your payment account" }));
    expect(account.getByText("Stopped")).toBeInTheDocument();
    expect(account.getByText(/The gateway refused your keys on .+\. Shoppers pay in cash/)).toBeInTheDocument();
    fireEvent.click(account.getByRole("button", { name: "Disconnect" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Disconnect Test gateway?")).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Disconnect" }));
    expect(await screen.findByRole("region", { name: "Connect your payment account" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests.some((request) => request.method === "DELETE")).toBe(true);
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${PATH}`]: () => ok({ ...open, connected }) });
    show();
    expect(await screen.findByText("حساب الدفع الخاص بك")).toBeInTheDocument();
    expect(screen.getByText("يعمل")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
