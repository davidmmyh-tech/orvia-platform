import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { giftSchema, giftText, toGiftRequest } from "./account-limits.schema";
import { AccountLimitsSection } from "./account-limits.section";

const limits = (overrides: object[] = [], gifts: object[] = []) => ({
  gifts,
  trial: {
    startsAt: "2026-01-01T10:00:00.000Z",
    endsAt: "2026-01-15T10:00:00.000Z",
    days: 14,
    replacedAt: null,
  },
  usage: {
    plan: "trial",
    trialEndsAt: "2026-01-15T10:00:00.000Z",
    features: [
      {
        feature: "users",
        limit: { unlimited: false, max: 2 },
        used: 2,
        overridden: false,
        addOns: 0,
      },
      {
        feature: "workspaces",
        limit: { unlimited: false, max: 1 },
        used: 1,
        overridden: overrides.length > 0,
        addOns: 2,
      },
      {
        feature: "aiCredits",
        limit: { unlimited: false, max: 100 },
        used: null,
        overridden: false,
        addOns: 0,
      },
    ],
    credits: {
      unlimited: false,
      allowance: 100,
      monthly: 40,
      packs: 500,
      nextResetAt: "2026-02-01T10:00:00.000Z",
    },
  },
  overrides,
  addOns: [
    {
      id: "ao1",
      feature: "workspaces",
      quantity: 2,
      credits: null,
      paymentId: "p1",
      boughtAt: "2026-01-03T10:00:00.000Z",
      removedAt: null,
    },
  ],
});

const entry = {
  id: "e1",
  at: "2026-01-02T10:00:00.000Z",
  kind: "spent",
  monthlyDelta: -60,
  packsDelta: 0,
  monthlyAfter: 40,
  packsAfter: 500,
  paymentId: null,
  detail: null,
};

describe("AccountLimitsSection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows AI credits and add-ons bought; the ledger loads when asked, older pages on demand", async () => {
    const requests = mockApi({
      "GET /v1/admin/customer-accounts/a1/limits": () => ok(limits()),
      "GET /v1/admin/customer-accounts/a1/credit-ledger": (r) =>
        ok(
          new URL(r.url).searchParams.get("before")
            ? {
                items: [
                  {
                    ...entry,
                    id: "e0",
                    kind: "monthly_reset",
                    monthlyDelta: 100,
                    monthlyAfter: 100,
                  },
                ],
                nextCursor: null,
              }
            : { items: [entry], nextCursor: "e1" },
        ),
    });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    expect(await screen.findByText("40 of 100")).toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();
    expect(screen.getByText(/2 × Workspaces/)).toBeInTheDocument();
    expect(requests.some((r) => r.url.includes("credit-ledger"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Show the credit ledger" }));
    expect(await screen.findByRole("rowheader", { name: "Spent" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load older entries" }));
    expect(await screen.findByRole("rowheader", { name: "Monthly reset" })).toBeInTheDocument();
  });

  it("shows the trial and usage; an override needs a number or unlimited, and a reason", async () => {
    const override = {
      feature: "workspaces",
      limit: { unlimited: true, max: null },
      reason: "Agency pilot",
      setAt: "2026-01-02T10:00:00.000Z",
      setByName: "Test Admin",
    };
    const requests = mockApi({
      "GET /v1/admin/customer-accounts/a1/limits": () => ok(limits()),
      "PUT /v1/admin/customer-accounts/a1/overrides/workspaces": () => ok(limits([override])),
    });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    expect(await screen.findByText(/Trial of 14 days/)).toBeInTheDocument();
    const row = screen.getByRole("rowheader", { name: "Workspaces" }).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: "Override" }));
    fireEvent.click(screen.getByRole("button", { name: "Save override" }));
    expect(await screen.findByText(/Set a whole number/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Unlimited"));
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), {
      target: { value: "Agency pilot" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save override" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Saved.");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      limit: { unlimited: true, max: null },
      reason: "Agency pilot",
    });
    expect(await screen.findByText(/Unlimited: Agency pilot/)).toBeInTheDocument();
  });

  it("gives a gift: what, how much, an optional message to the customer, and a reason", async () => {
    const gift = { id: "g1", feature: "storageMb", quantity: 500, reason: "Sorry for the outage", message: "Thank you for your patience.", givenAt: "2026-01-04T10:00:00.000Z", givenByName: "Test Admin", revokedAt: null, revokedByName: null, revokeReason: null, takenBack: null };
    const requests = mockApi({
      "GET /v1/admin/customer-accounts/a1/limits": () => ok(limits()),
      "POST /v1/admin/customer-accounts/a1/gifts": () => ok(limits([], [gift])),
    });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Give a gift" }));
    // Nothing is sent without an amount and a reason.
    fireEvent.click(screen.getByRole("button", { name: "Give" }));
    expect(await screen.findByText("Set a whole number from 1 to 1,000,000.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "POST")).toBe(false);

    const what = screen.getByRole("combobox", { name: "What" });
    expect(what).toHaveTextContent("AI credits (never expire)");
    fireEvent.keyDown(what, { key: "ArrowDown" });
    fireEvent.keyDown(await screen.findByRole("option", { name: "Storage (MB)" }), { key: "Enter" });
    fireEvent.change(screen.getByLabelText("How much"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("Message to the customer (optional)"), { target: { value: " Thank you for your patience. " } });
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), { target: { value: "Sorry for the outage" } });
    fireEvent.click(screen.getByRole("button", { name: "Give" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Given. The owner has been told.");
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ feature: "storageMb", quantity: 500, reason: "Sorry for the outage", message: "Thank you for your patience." });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    const row = (await screen.findByRole("rowheader", { name: "500 MB of storage" })).closest("tr")!;
    expect(row).toHaveTextContent("Test Admin");
    expect(row).toHaveTextContent("Thank you for your patience.");
  });

  it("takes a gift back with a reason, and shows what left the balance", async () => {
    const gift = { id: "g1", feature: "aiCredits", quantity: 500, reason: "Sorry for the outage", message: null, givenAt: "2026-01-04T10:00:00.000Z", givenByName: "Test Admin", revokedAt: null, revokedByName: null, revokeReason: null, takenBack: null };
    const back = { ...gift, revokedAt: "2026-01-05T10:00:00.000Z", revokedByName: "Test Admin", revokeReason: "Given by mistake", takenBack: 200 };
    const requests = mockApi({
      "GET /v1/admin/customer-accounts/a1/limits": () => ok(limits([], [gift])),
      "POST /v1/admin/customer-accounts/a1/gifts/g1/revoke": () => ok(limits([], [back])),
    });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Take back" }));
    expect(screen.getByRole("dialog", { name: "Take back 500 AI credits?" })).toHaveTextContent("What is left of these credits leaves the balance");
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), { target: { value: "Given by mistake" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Take back" }));
    // The gift's row no longer offers the dialog, so it closes with the change.
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ reason: "Given by mistake" });
    const row = (await screen.findByRole("rowheader", { name: /500 AI credits/ })).closest("tr")!;
    expect(row).toHaveTextContent("Taken back");
    expect(row).toHaveTextContent("Given by mistake (200 credits left the balance)");
    expect(within(row).queryByRole("button", { name: "Take back" })).not.toBeInTheDocument();
  });

  it("does not offer as a gift what the account has without limit", async () => {
    const data = limits();
    data.usage.features[2]!.limit = { unlimited: true, max: null as never };
    mockApi({ "GET /v1/admin/customer-accounts/a1/limits": () => ok(data) });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    expect(await screen.findByText(/What this account has without limit is not offered/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Give a gift" }));
    const what = screen.getByRole("combobox", { name: "What" });
    expect(what).toHaveTextContent("Storage (MB)");
    fireEvent.keyDown(what, { key: "ArrowDown" });
    await screen.findByRole("option", { name: "Users" });
    expect(screen.queryByRole("option", { name: "AI credits (never expire)" })).not.toBeInTheDocument();
  });

  it("knows a gift's rules and words", () => {
    const values = { feature: "users" as const, quantity: "1", message: "", reason: "Test reason" };
    expect(giftSchema.safeParse(values).success).toBe(true);
    for (const quantity of ["0", "1.5", "-2", "", "10000000"]) expect(giftSchema.safeParse({ ...values, quantity }).success).toBe(false);
    expect(giftSchema.safeParse({ ...values, reason: "x" }).success).toBe(false);
    expect(toGiftRequest(values)).toEqual({ feature: "users", quantity: 1, reason: "Test reason", message: null });
    expect(giftText({ feature: "users", quantity: 1 })).toBe("1 user");
    expect(giftText({ feature: "aiCredits", quantity: 1500 })).toBe("1,500 AI credits");
    expect(giftText({ feature: "workspaces", quantity: 2 })).toBe("2 workspaces");
  });

  it("moves the trial's end, keeping its time of day", async () => {
    const requests = mockApi({
      "GET /v1/admin/customer-accounts/a1/limits": () => ok(limits()),
      "PUT /v1/admin/customer-accounts/a1/trial-end": () => ok(limits()),
    });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Change end" }));
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), {
      target: { value: "Asked for more time" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Changed.");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      endsAt: "2026-01-15T10:00:00.000Z",
      reason: "Asked for more time",
    });
  });
});
