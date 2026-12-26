import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { flagsOn } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { SignInPage } from "../features/sign-in/sign-in.page";
import { SignUpPage } from "../features/sign-up/sign-up.page";

const chosen: ChosenPlan = { packageKey: "starter", period: "month_12", workspaces: 1, websites: 0, creditBlocks: 2 };
const QUOTE = "GET /v1/packages/starter/quote";
const answer = (extra: object = {}) => ({
  packageId: "p1",
  packageKey: "starter",
  name: { en: "Test starter", ar: "اختبار starter" },
  period: "month_12",
  currency: "EGP",
  planAmount: 349_000,
  workspaces: { count: 1, amount: 99_000 },
  websites: { count: 0, amount: 0 },
  aiCredits: { blocks: 2, credits: 1_000, amount: 98_000 },
  total: 546_000,
  betterDeal: null,
  ...extra,
});
const serve = (reply: () => ReturnType<typeof ok>) => mockApi({ [QUOTE]: reply, "GET /v1/flags": () => ok(flagsOn) });

/** The plan chosen on the landing, beside signing up and in (sign-up-and-sign-in.md, A plan chosen first). */
describe("ChosenPlanCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the step, the plan, what was added and the API's total beside signing up; signing in keeps the choice", async () => {
    const requests = serve(() => ok(answer()));
    await renderWithRouter(<SignUpPage chosen={chosen} />, "/sign-up");
    const card = within(screen.getByRole("region", { name: "The plan you chose" }));
    expect(await card.findByText("Test starter, 12 months")).toBeInTheDocument();
    expect(card.getByText(/^EGP\s5,460$/)).toBeInTheDocument();
    expect(card.getByText("+1 workspace and +1,000 credits a month")).toBeInTheDocument();
    expect(card.getByRole("link", { name: "Change" }).getAttribute("href")).toMatch(/\/plan\?plan=starter&period=month_12&workspaces=1&blocks=2$/);
    expect(within(screen.getByRole("list", { name: "Getting your plan" })).getByText("Account").closest("li")).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/sign-in?plan=starter&period=month_12&workspaces=1&blocks=2");
    // Only the choice is asked about: a price never comes from the address.
    expect(new URL(requests.find((r) => r.url.includes("/quote"))!.url).search).toBe("?period=month_12&workspaces=1&websites=0&creditBlocks=2");
  });

  it("says calmly that a changed address or a plan off sale can't be bought, and leaves the form", async () => {
    serve(() => apiError(404, "not_found"));
    await renderWithRouter(<SignUpPage chosen={chosen} />, "/sign-up");
    expect(await screen.findByText(/^This plan isn't on sale as you chose it/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeEnabled();
  });

  it("asks again when the amount could not be read, in Arabic beside signing in", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    let fail = true;
    serve(() => (fail ? apiError(500, "internal_error") : ok(answer())));
    await renderWithRouter(<SignInPage chosen={chosen} onSignedIn={vi.fn()} />, "/sign-in");
    const retry = await screen.findByRole("button", { name: "جرّب تاني" });
    fail = false;
    fireEvent.click(retry);
    expect(await screen.findByText("اختبار starter، 12 شهر")).toBeInTheDocument();
  });

  it("is not there for someone who chose nothing", async () => {
    serve(() => ok(answer()));
    await renderWithRouter(<SignUpPage />, "/sign-up");
    expect(await screen.findByLabelText("Email")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "The plan you chose" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Getting your plan" })).not.toBeInTheDocument();
  });
});
