import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount, meUsage } from "@/test/me-fixtures";
import { apiError, mockApi, renderWithRouter } from "@/test/render";
import { PlanStatus } from "./plan-banner";
import type { Me } from "./session";

/** The free account: no plan, never paid. */
const free = (extra: Partial<Me["accounts"][number]> = {}) =>
  meAccount({ plan: "none", planEnded: false, usage: meUsage({ plan: "none", includesMarketing: false }), ...extra });
/** A paid plan that ended. */
const ended = (extra: Partial<Me["accounts"][number]> = {}) => free({ planEnded: true, ...extra });

const FREE = "You're on the free account: everything works. Going live needs a plan: publishing your store, connecting accounts and posting.";

/** The chip opens its popover: what it says is read there. */
const open = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

describe("PlanStatus", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("on the free account the top bar says so, and its popover says everything works and going live needs a plan, with Choose a plan for the owner", async () => {
    await renderWithRouter(<PlanStatus account={free()} />, "/");
    await open("Free account");
    expect(await screen.findByText(FREE)).toBeInTheDocument();
    // A normal state, not a problem: no alert.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
  });

  it("shows nothing with a plan, or while the account is being deleted", async () => {
    const { container } = await renderWithRouter(
      <>
        <PlanStatus account={meAccount()} />
        <PlanStatus account={free({ deletionScheduledFor: "2026-02-01T00:00:00.000Z" })} />
      </>,
      "/",
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("after a paid plan ended says so and what still works, with Choose a plan for the owner", async () => {
    await renderWithRouter(<PlanStatus account={ended()} />, "/");
    await open("Plan ended");
    expect(
      await screen.findByText(
        "Your plan has ended. Everything still works except going live: your store isn't public, and connecting accounts and posting wait for a plan.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toBeInTheDocument();
  });

  it("lets anyone else ask the owner, once; asked already today counts as done", async () => {
    const requests = mockApi({ "POST /v1/accounts/a1/plan-request": () => ({ status: 204 }) });
    const { unmount } = await renderWithRouter(<PlanStatus account={ended({ role: "member" })} />, "/");
    await open("Plan ended");
    expect(screen.queryByRole("link", { name: "Choose a plan" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Ask the owner" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Done. We emailed the owner.");
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
    unmount();
    mockApi({ "POST /v1/accounts/a1/plan-request": () => apiError(429, "rate_limited") });
    await renderWithRouter(<PlanStatus account={free({ role: "admin" })} />, "/");
    await open("Free account");
    fireEvent.click(await screen.findByRole("button", { name: "Ask the owner" }));
    expect(await screen.findByRole("status")).toHaveTextContent("You already asked the owner today.");
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<PlanStatus account={free({ role: "member" })} />, "/");
    await open("حساب مجاني");
    expect(await screen.findByText(/^حسابك مجاني: كل حاجة شغالة\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "اطلب من مالك الحساب" })).toBeInTheDocument();
  });
});
