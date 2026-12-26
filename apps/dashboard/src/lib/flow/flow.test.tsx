import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount, meAddOns, meLines, meUsage } from "@/test/me-fixtures";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { CostNote } from "./cost-note";
import { pausedTarget, PausedWay, personEnds } from "./paused-way";

const me = (account: ReturnType<typeof meAccount>) => ({ accounts: [account], workspaces: [{ id: "w1", accountId: account.id }] });
const noCredits = meUsage({ credits: { unlimited: false, allowance: 500, monthly: 0, packs: 0, low: true, nextResetAt: null } });

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

/** ai-and-chat.md, Proposals; plan-and-tasks.md, The plan */
describe("CostNote", () => {
  it("says what the button does and costs, with the credits left", async () => {
    await renderWithRouter(<CostNote kind="confirm" account={meAccount()} />);
    expect(screen.getByText(/^Confirming starts the work and uses credits\. You see what each draft used, and nothing is posted or published until you approve it\./)).toHaveTextContent("820 credits left.");
  });

  it("says when none are left, and only the fixed line while the account is not known", async () => {
    const { unmount } = await renderWithRouter(<CostNote kind="plan" account={meAccount({ usage: noCredits })} />);
    expect(screen.getByText(/^Approving starts the work and uses credits/)).toHaveTextContent("No credits left.");
    unmount();
    await renderWithRouter(<CostNote kind="ask" account={undefined} />);
    expect(screen.getByText("Asking for a plan uses credits. The plan says what it used, and nothing starts until you approve it.")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<CostNote kind="confirm" account={meAccount()} />);
    expect(screen.getByText(/^لما تأكّد، الشغل بيبدأ وبيستخدم رصيد/)).toHaveTextContent(/فاضل .+ رصيد\./);
  });
});

/** plan-and-tasks.md, Running the tasks */
describe("the way on from paused work", () => {
  it("is the person's only for what they may settle", () => {
    expect(personEnds("credits_exhausted")).toBe(true);
    expect(personEnds("ai_media_closed")).toBe(false);
    expect(personEnds(null)).toBe(false);
    const as = (role: "owner" | "admin" | "member") => meAccount({ role });
    expect(pausedTarget("credits_exhausted", as("owner"))).toEqual({ to: "/accounts/$accountId/billing", buy: true });
    expect(pausedTarget("credits_exhausted", as("admin"))).toEqual({ to: "/accounts/$accountId/billing", buy: false });
    expect(pausedTarget("credits_exhausted", as("member"))).toBeNull();
    expect(pausedTarget("plan_required", as("owner"))).toEqual({ to: "/accounts/$accountId/billing/plans" });
    expect(pausedTarget("plan_required", as("admin"))).toBeNull();
    expect(pausedTarget("brief_incomplete", as("admin"))).toEqual({ to: "/w/$workspaceId/brief" });
    expect(pausedTarget("brief_incomplete", as("member"))).toBeNull();
  });

  it("gives the owner the ways to more credits, and a member the words for who adds them", async () => {
    mockApi({ "GET /v1/auth/me": () => ok(me(meAccount())), "GET /v1/accounts/a1/add-ons": () => ok(meAddOns()), "GET /v1/accounts/a1/lines": () => ok(meLines()) });
    const { unmount } = await renderWithRouter(<PausedWay workspaceId="w1" reason="credits_exhausted" />);
    expect(await screen.findByRole("link", { name: "Top up once" })).toHaveAttribute("href", "/accounts/a1/billing?buy=aiCredits");
    unmount();
    mockApi({ "GET /v1/auth/me": () => ok(me(meAccount({ role: "member" }))) });
    await renderWithRouter(<PausedWay workspaceId="w1" reason="credits_exhausted" />);
    expect(await screen.findByText("The account's owner can add more. Ask them.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("leads the owner to the plans for a plan, lets a member with no plan ask the owner, and says nothing for a reason that is not theirs", async () => {
    mockApi({ "GET /v1/auth/me": () => ok(me(meAccount({ plan: "none" }))) });
    const first = await renderWithRouter(<PausedWay workspaceId="w1" reason="plan_required" />);
    expect(await screen.findByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
    first.unmount();
    mockApi({ "GET /v1/auth/me": () => ok(me(meAccount({ role: "member", plan: "none" }))) });
    const second = await renderWithRouter(<PausedWay workspaceId="w1" reason="plan_required" />);
    expect(await screen.findByRole("button", { name: "Ask the owner" })).toBeInTheDocument();
    second.unmount();
    const requests = mockApi({});
    const { container } = await renderWithRouter(<PausedWay workspaceId="w1" reason="ai_media_closed" />);
    expect(container).toBeEmptyDOMElement();
    expect(requests).toHaveLength(0);
  });

  it("opens the brief for who may finish it, in Arabic too", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "GET /v1/auth/me": () => ok(me(meAccount({ role: "admin" }))) });
    await renderWithRouter(<PausedWay workspaceId="w1" reason="brief_incomplete" />);
    expect(await screen.findByRole("link", { name: "جهّز مساحة العمل" })).toHaveAttribute("href", "/w/w1/brief");
  });
});
