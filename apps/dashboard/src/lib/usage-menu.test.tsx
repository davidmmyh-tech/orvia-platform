import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { meAccount, meAddOns, meLines, meUsage } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { MB, storageUse } from "./limits";
import type { Me } from "./session";
import { UsageMenu } from "./usage-menu";

type Account = Me["accounts"][number];

/** The free account: no plan, never paid. */
const free = (extra: Partial<Account> = {}) => meAccount({ plan: "none", planEnded: false, usage: meUsage({ plan: "none", includesMarketing: false }), ...extra });
/** A paid plan that ended. */
const ended = (extra: Partial<Account> = {}) => free({ planEnded: true, ...extra });
const withStorage = (usedBytes: number, limitBytes: number | null) =>
  meAccount({ usage: meUsage({ storage: { usedBytes, limitBytes, unlimited: limitBytes === null, baseBytes: 0 } }) });

const FREE = "You're on the free account: everything works. Going live needs a plan: publishing your store, connecting accounts and posting.";

const sale = (forSale?: string[]) => mockApi({ "GET /v1/accounts/a1/add-ons": () => ok(meAddOns(forSale)), "POST /v1/accounts/a1/plan-request": () => ({ status: 204 }) });
const show = (account: Account, extra: Partial<{ workspaceId: string | null; showPlan: boolean; showStorage: boolean }> = {}) =>
  renderWithRouter(<UsageMenu account={account} workspaceId="w1" showPlan showStorage {...extra} />, "/");
/** The top bar's button opens the panel: what it says is read there. */
const open = async (name: RegExp | string) => {
  fireEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("dialog");
};

describe("storageUse", () => {
  it("says what is left and how full the storage is", () => {
    expect(storageUse(withStorage(12 * MB, 1024 * MB))).toEqual({ usedBytes: 12 * MB, limitBytes: 1024 * MB, leftBytes: 1012 * MB, percent: 1, tone: "default" });
    expect(storageUse(withStorage(850 * MB, 1000 * MB))).toMatchObject({ percent: 85, tone: "warn" });
    expect(storageUse(withStorage(1000 * MB, 1000 * MB))).toMatchObject({ leftBytes: 0, percent: 100, tone: "error" });
  });

  it("never reads below nothing left, and a limit of nothing is full", () => {
    // More in use than the limit: after a plan with less storage.
    expect(storageUse(withStorage(1200 * MB, 1000 * MB))).toMatchObject({ leftBytes: 0, percent: 100, tone: "error" });
    expect(storageUse(withStorage(0, 0))).toMatchObject({ leftBytes: 0, percent: 100, tone: "error" });
  });

  it("has no limit to fill when unlimited", () => {
    expect(storageUse(withStorage(5 * MB, null))).toEqual({ usedBytes: 5 * MB, limitBytes: null, leftBytes: null, percent: 0, tone: "default" });
  });
});

/** The top bar's one item for the plan, the credits and the storage (decided 2026-12-23). */
describe("UsageMenu", () => {
  beforeEach(() => sale());
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the credits left; its panel says how they split, the storage, and its way to billing", async () => {
    await show(meAccount());
    const panel = await open("AI credits: 820");
    expect(within(panel).getByText(/320 this month, 500 from packs/)).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "Billing" })).toHaveAttribute("href", "/accounts/a1/billing");
    // Enough credits: no way to buy more is pushed.
    expect(within(panel).queryByRole("link", { name: "Top up once" })).not.toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "Open files" })).toHaveAttribute("href", "/w/w1/files");
    // A paid plan is not a state to tell.
    expect(within(panel).queryByText("Free account")).not.toBeInTheDocument();
  });

  it("leaves billing to those who manage the account", async () => {
    await show(meAccount({ role: "member" }));
    const panel = await open("AI credits: 820");
    expect(within(panel).queryByRole("link", { name: "Billing" })).not.toBeInTheDocument();
  });

  it("when credits run low, helps: the owner tops up once or gets more every month, only from what is on sale; a member is told who can", async () => {
    const low = (role: Account["role"] = "owner") => meAccount({ role, usage: meUsage({ credits: { unlimited: false, allowance: 500, monthly: 60, packs: 0, low: true, nextResetAt: null } }) });
    const monthly = { now: { blocks: 0, credits: 0 }, next: 0, offer: { monthlyPrice: 4_900, amount: 4_900, credits: 500 }, max: 50, unavailable: null };
    const serve = (forSale: string[], credits: object | null) => mockApi({ "GET /v1/accounts/a1/add-ons": () => ok(meAddOns(forSale)), "GET /v1/accounts/a1/lines": () => ok(meLines(true, { credits })) });
    serve(["aiCredits"], monthly);
    let view = await show(low());
    let panel = await open("AI credits: 60");
    expect(within(panel).getByText("Your AI credits are running low.")).toBeInTheDocument();
    expect(await within(panel).findByRole("link", { name: "Top up once" })).toHaveAttribute("href", "/accounts/a1/billing?buy=aiCredits");
    expect(await within(panel).findByRole("link", { name: "Get more every month" })).toHaveAttribute("href", "/accounts/a1/billing/customize");
    view.unmount();

    serve([], null);
    view = await show(low());
    panel = await open("AI credits: 60");
    expect(await within(panel).findByRole("link", { name: "Change plan" })).toBeInTheDocument();
    expect(within(panel).queryByRole("link", { name: "Top up once" })).not.toBeInTheDocument();
    view.unmount();

    await show(low("member"));
    panel = await open("AI credits: 60");
    expect(within(panel).getByText("The account's owner can add more. Ask them.")).toBeInTheDocument();
    expect(within(panel).queryByRole("link", { name: /Top up|Get more|Billing/ })).not.toBeInTheDocument();
  });

  it("on the free account says so on the button, and its panel says going live needs a plan, with Choose a plan for the owner", async () => {
    await show(free());
    expect(await screen.findByRole("button", { name: "AI credits: 820. Free account" })).toHaveTextContent("Free");
    const panel = await open("AI credits: 820. Free account");
    expect(within(panel).getByText(FREE)).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
  });

  it("leaves the plan out while the account is being deleted, and on the go-live pages where the marketing notice says it", async () => {
    const { unmount } = await show(free({ deletionScheduledFor: "2026-02-01T00:00:00.000Z" }));
    expect(await screen.findByRole("button", { name: "AI credits: 820" })).not.toHaveTextContent("Free");
    unmount();
    await show(free(), { showPlan: false });
    expect(await screen.findByRole("button", { name: "AI credits: 820" })).toBeInTheDocument();
  });

  it("marks what needs the person: a plan that ended, no credits, storage nearly full", async () => {
    const { unmount } = await show(ended());
    const panel = await open("AI credits: 820. Plan ended. Needs your attention");
    expect(within(panel).getByText(/^Your plan has ended\./)).toBeInTheDocument();
    unmount();
    const none = meUsage({ credits: { unlimited: false, allowance: 0, monthly: 0, packs: 0, low: true, nextResetAt: null } });
    const second = await show(meAccount({ usage: none }));
    expect(await screen.findByRole("button", { name: "AI credits: 0. Needs your attention" })).toBeInTheDocument();
    second.unmount();
    await show(withStorage(900 * MB, 1000 * MB));
    const full = await open(/Needs your attention$/);
    expect(within(full).getByText("Storage: 900 MB of 1,000 MB used")).toBeInTheDocument();
  });

  it("leaves storage out without a workspace or with brand assets off", async () => {
    const { unmount } = await show(meAccount(), { workspaceId: null });
    let panel = await open("AI credits: 820");
    expect(within(panel).queryByRole("link", { name: "Open files" })).not.toBeInTheDocument();
    unmount();
    await show(meAccount(), { showStorage: false });
    panel = await open("AI credits: 820");
    expect(within(panel).queryByText(/^Storage/)).not.toBeInTheDocument();
  });

  it("lets anyone else ask the owner, once; asked already today counts as done", async () => {
    const requests = sale();
    const { unmount } = await show(ended({ role: "member" }));
    let panel = await open(/Plan ended/);
    expect(within(panel).queryByRole("link", { name: "Choose a plan" })).not.toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Ask the owner" }));
    expect(await within(panel).findByRole("status")).toHaveTextContent("Done. We emailed the owner.");
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
    unmount();
    mockApi({ "GET /v1/accounts/a1/add-ons": () => ok(meAddOns()), "POST /v1/accounts/a1/plan-request": () => apiError(429, "rate_limited") });
    await show(free({ role: "admin" }));
    panel = await open(/Free account/);
    fireEvent.click(within(panel).getByRole("button", { name: "Ask the owner" }));
    expect(await within(panel).findByRole("status")).toHaveTextContent("You already asked the owner today.");
  });

  it("says unlimited, and works in Arabic", async () => {
    const unlimited = meUsage({ credits: { unlimited: true, allowance: null, monthly: 0, packs: 0, low: false, nextResetAt: null } });
    const { unmount } = await show(meAccount({ usage: unlimited }));
    expect(await screen.findByRole("button", { name: "AI credits: unlimited" })).toHaveTextContent("∞");
    unmount();
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await show(free({ role: "member" }));
    const panel = await open("رصيد الذكاء الاصطناعي: 820. حساب مجاني");
    expect(within(panel).getByText(/^حسابك مجاني: كل حاجة شغالة\./)).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "اطلب من مالك الحساب" })).toBeInTheDocument();
  });
});
