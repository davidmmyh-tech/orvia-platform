import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { EndGivenPlanDialog } from "./end-given-plan.dialog";
import { GivePlanPage } from "./give-plan.page";
import { givePlanSchema, toChoice, withinOffer } from "./give-plan.schema";
import type { PlanChoice, PublicPackage } from "../../shared/billing.service";

const ACCOUNT = "/v1/admin/customer-accounts/a1";
const place = { monthlyPrice: 19_900, max: 5 };
const pkg = (id: string, name: string, extras: object, periods = ["month_1", "month_12"]) => ({
  id,
  key: id,
  name: { en: name, ar: "باقة" },
  prices: periods.map((period) => ({ period, amount: 34_900, currency: "EGP" })),
  extras: { workspaces: null, websites: null, aiCredits: null, ...extras },
});
const starter = pkg("p1", "Test starter", { workspaces: place, websites: place, aiCredits: { monthlyPrice: 9_900, credits: 500, max: 20 } });
const plain = pkg("p2", "Test plain", {}, ["month_1"]);
const sale = { packages: [starter, plain] };
const none = { subscription: null, givenPlan: null, periods: [], payments: [], refundRequests: [] };

/** Answers as the API does: a line per thing added. The second workspace has no place. */
const quoteOf = ({ period, lines }: PlanChoice) => {
  const added = [...Array(lines?.workspaces ?? 0).fill("workspaces"), ...Array(lines?.aiCredits ?? 0).fill("aiCredits")] as string[];
  const amounts = added.map((feature) => ({ feature, amount: feature === "workspaces" ? 19_900 : 9_900 }));
  return {
    period,
    planAmount: 34_900,
    currency: "EGP",
    total: 34_900 + amounts.reduce((sum, line) => sum + line.amount, 0),
    lines: amounts,
    offers: [],
    covered: { workspaces: 1, websites: 0 },
    slotsToKeepAll: 1,
    workspaces: [
      { id: "w1", name: "Test Business 1", stays: true },
      { id: "w2", name: "Test Business 2", stays: added.includes("workspaces") },
    ],
  };
};
const page = (handlers: Parameters<typeof mockApi>[0] = {}) =>
  mockApi({
    "GET /v1/packages": () => ok(sale),
    [`GET ${ACCOUNT}/billing`]: () => ok(none),
    [`POST ${ACCOUNT}/given-plan/quote`]: async (request) => ok(quoteOf((await request.json()) as PlanChoice)),
    ...handlers,
  });
const open = (onGiven = vi.fn()) => {
  renderWithApp(<GivePlanPage accountId="a1" back={null} onGiven={onGiven} />);
  return onGiven;
};
const summary = () => within(screen.getByRole("region", { name: "What you're giving" }));

describe("giving a plan", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("adds what an owner could add, shows the normal price from the API, and sends it once with the reason", async () => {
    let sent: Record<string, unknown> = {};
    page({
      [`POST ${ACCOUNT}/given-plan`]: async (request) => {
        sent = (await request.json()) as Record<string, unknown>;
        return ok(none);
      },
    });
    const onGiven = open();
    const button = await screen.findByRole("button", { name: "Give this plan" });
    await waitFor(() => expect(button).toBeEnabled());
    // No room for the second workspace until a place is added.
    expect(screen.getByText("Will be locked")).toBeInTheDocument();
    const more = screen.getAllByRole("button", { name: "More" });
    fireEvent.click(more[0]!);
    fireEvent.click(more[2]!);
    expect(await summary().findByText("Extra monthly credits: +500 credits a month")).toBeInTheDocument();
    await waitFor(() => expect(summary().getByText(/^EGP\s647$/)).toBeInTheDocument());
    expect(screen.queryByText("Will be locked")).not.toBeInTheDocument();
    expect(screen.getByText(/^EGP\s0$/)).toBeInTheDocument();

    // Never without a reason.
    fireEvent.click(button);
    expect(await screen.findByText("Write at least 3 characters.")).toBeInTheDocument();
    expect(sent).toEqual({});
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), { target: { value: " Pilot customer " } });
    fireEvent.click(button);
    await waitFor(() => expect(onGiven).toHaveBeenCalled());
    expect(sent).toEqual({ packageId: "p1", period: "month_1", lines: { workspaces: 1, websites: 0, aiCredits: 1 }, startKey: expect.any(String), reason: "Pilot customer", message: null });
  });

  it("says why it was refused and keeps what was chosen", async () => {
    page({ [`POST ${ACCOUNT}/given-plan`]: () => apiError(409, "subscription_exists") });
    const onGiven = open();
    const button = await screen.findByRole("button", { name: "Give this plan" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), { target: { value: "Pilot customer" } });
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(onGiven).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Reason (for the audit record)")).toHaveValue("Pilot customer");
  });

  it("offers nothing to an account that has a plan, and says so when nothing is on sale", async () => {
    page({ [`GET ${ACCOUNT}/billing`]: () => ok({ ...none, subscription: { status: "active" } }) });
    open();
    expect(await screen.findByText(/^This account already has a plan/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Give this plan" })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
    page({ "GET /v1/packages": () => ok({ packages: [] }) });
    open();
    expect(await screen.findByText(/^No package is on sale/)).toBeInTheDocument();
  });

  it("sends only what the package offers", () => {
    const wanted = { workspaces: 9, websites: 1, aiCredits: 2 };
    expect(withinOffer(starter as unknown as PublicPackage, wanted)).toEqual({ ...wanted, workspaces: 5 });
    const nothing = withinOffer(plain as unknown as PublicPackage, wanted);
    expect(toChoice(plain as unknown as PublicPackage, "month_1", nothing, null)).toEqual({ packageId: "p2", period: "month_1" });
    expect(toChoice(plain as unknown as PublicPackage, "month_1", nothing, ["w2"])).toMatchObject({ keepWorkspaceIds: ["w2"] });
    expect(givePlanSchema.safeParse({ reason: "  a ", message: "" }).success).toBe(false);
  });
});

describe("ending a given plan", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("ends it with a reason, and never without one", async () => {
    let sent: unknown;
    mockApi({
      [`POST ${ACCOUNT}/given-plan/end`]: async (request) => {
        sent = await request.json();
        return ok(none);
      },
    });
    renderWithApp(<EndGivenPlanDialog accountId="a1" />);
    fireEvent.click(screen.getByRole("button", { name: "End plan" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "End plan" }));
    expect(await dialog.findByText("Write at least 3 characters.")).toBeInTheDocument();
    expect(sent).toBeUndefined();
    fireEvent.change(dialog.getByLabelText("Reason (for the audit record)"), { target: { value: "Pilot is over" } });
    fireEvent.click(dialog.getByRole("button", { name: "End plan" }));
    expect(await dialog.findByText("The plan ended.")).toBeInTheDocument();
    expect(sent).toEqual({ reason: "Pilot is over" });
  });
});
