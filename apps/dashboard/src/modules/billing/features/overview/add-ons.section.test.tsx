import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import {
  addOns,
  boughtPeople,
  boughtWorkspaces,
  state,
  usage,
} from "../../shared/billing.fixtures";
import { BillingPage } from "./billing.page";

const path = "/accounts/a1/billing";
const page = (extra: Record<string, () => unknown> = {}) => ({
  "GET /v1/accounts/a1/subscription": () => ok(state()),
  "GET /v1/accounts/a1/usage": () => ok(usage()),
  "GET /v1/accounts/a1/add-ons": () => ok(addOns()),
  ...extra,
});

describe("Add-ons on the billing page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("lists what can be added, with its price; unlimited features are not offered", async () => {
    mockApi(page());
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByRole("heading", { name: "Add to your plan" })).toBeInTheDocument();
    expect(screen.getByText("More people")).toBeInTheDocument();
    expect(screen.getByText(/for each person, once/)).toBeInTheDocument();
    expect(screen.queryByText("AI credit packs")).not.toBeInTheDocument();
    // An extra workspace is not an add-on: it is a renewing line (billing/renewing-lines.md).
    expect(screen.queryByText("More workspaces")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add more" })).toHaveLength(1);
  });

  it("the owner buys room for two more people: the total follows the quantity, and the page refreshes", async () => {
    let bought = false;
    const requests = mockApi(
      page({
        "GET /v1/accounts/a1/add-ons": () => ok(addOns(bought ? { bought: [boughtPeople] } : {})),
        "POST /v1/accounts/a1/add-ons": () => {
          bought = true;
          return ok(
            { status: "succeeded", paymentId: "p2", addOn: boughtPeople, checkoutUrl: null },
            201,
          );
        },
        "GET /v1/accounts/a1/payments": () => ok([]),
        "GET /v1/auth/me": () => apiError(401, "unauthorized"),
      }),
    );
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    await screen.findByText("More people");
    fireEvent.click(screen.getAllByRole("button", { name: "Add more" })[0]!);
    expect(
      await screen.findByRole("heading", { name: "Add people to your plan" }),
    ).toBeInTheDocument();
    expect(screen.getByText("This is a test payment: no money is taken.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("How many people"), { target: { value: "2" } });
    fireEvent.click(await screen.findByRole("button", { name: /Pay EGP\s?198/ }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const sent = await requests.find((r) => r.method === "POST")!.json();
    expect(sent).toMatchObject({
      feature: "users",
      quantity: 2,
      purchaseKey: expect.any(String),
    });
    expect(await screen.findByText("People added: 2")).toBeInTheDocument();
  });

  it("opens the add-on asked for on arrival (Buy more at a limit), and says when it closes", async () => {
    mockApi(page());
    const closed = vi.fn();
    await renderWithRouter(
      <BillingPage accountId="a1" isOwner buy="users" onBuyClosed={closed} />,
      path,
    );
    const dialog = await screen.findByRole("dialog", { name: "Add people to your plan" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(closed).toHaveBeenCalled());
  });

  it("refuses a quantity outside 1 to 100 before calling the API", async () => {
    const requests = mockApi(page());
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    fireEvent.click((await screen.findAllByRole("button", { name: "Add more" }))[0]!);
    fireEvent.change(await screen.findByLabelText("How many people"), { target: { value: "101" } });
    fireEvent.click(screen.getByRole("button", { name: "Pay" }));
    expect(await screen.findByText("Choose a whole number from 1 to 100.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "POST")).toBe(false);
  });

  it("shows a refusal from the API in the dialog", async () => {
    mockApi(page({ "POST /v1/accounts/a1/add-ons": () => apiError(403, "add_ons_closed") }));
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    fireEvent.click((await screen.findAllByRole("button", { name: "Add more" }))[0]!);
    fireEvent.click(await screen.findByRole("button", { name: /Pay EGP/ }));
    expect(await screen.findByText(/Adding to a plan is paused for now/)).toBeInTheDocument();
  });

  it("members see the prices and what was bought (a workspace bought before lines too), without buying", async () => {
    mockApi(
      page({
        "GET /v1/accounts/a1/add-ons": () =>
          ok(addOns({ bought: [{ ...boughtWorkspaces, removedAt: "2026-01-12T09:00:00.000Z" }] })),
      }),
    );
    await renderWithRouter(<BillingPage accountId="a1" isOwner={false} />, path);
    expect(await screen.findByText("More people")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add more" })).not.toBeInTheDocument();
    expect(screen.getByText("Workspaces added: 2")).toBeInTheDocument();
    expect(screen.getByText("Refunded")).toBeInTheDocument();
  });

  it("is hidden while buying is closed and nothing was bought", async () => {
    mockApi(page({ "GET /v1/accounts/a1/add-ons": () => ok(addOns({ open: false })) }));
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    await screen.findByText("2 of 3");
    expect(screen.queryByRole("heading", { name: "Add to your plan" })).not.toBeInTheDocument();
  });

  it("shows the AI credits left, when they reset, and packs, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi(
      page({
        "GET /v1/accounts/a1/usage": () =>
          ok(
            usage({
              credits: {
                unlimited: false,
                allowance: 500,
                monthly: 320,
                packs: 100,
                nextResetAt: "2026-02-05T09:00:00.000Z",
              },
            }),
          ),
      }),
    );
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByText("فاضل 320 من 500")).toBeInTheDocument();
    expect(screen.getAllByText(/بيتجدد يوم/).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/كل حاجة فريقك بيعملها بتاخد من الرصيد على قد تكلفتها الفعلية/),
    ).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "ضيف على باقتك" })).toBeInTheDocument();
  });
});
