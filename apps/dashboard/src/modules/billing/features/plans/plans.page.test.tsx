import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { activeSubscription, packages, state } from "../../shared/billing.fixtures";
import { PlansPage } from "./plans.page";

const path = "/accounts/a1/billing/plans";
/** A price line: the amount, then "per month" or similar in its own span. */
const price = (text: string) => (_: string, el: Element | null) => el?.tagName === "P" && (el.textContent ?? "").replace(/\s/g, " ").startsWith(text);
const serve = (subscription: unknown = null, extra: object = {}, offered: object = packages) =>
  mockApi({
    "GET /v1/accounts/a1/subscription": () => ok(state(subscription, extra)),
    "GET /v1/packages": () => ok(offered),
    "GET /v1/auth/me": () => apiError(401, "unauthorized"),
  });

describe("PlansPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows each package at its period's price with the saving, and one button that leads to customising it", async () => {
    serve();
    await renderWithRouter(<PlansPage accountId="a1" />, path);
    expect((await screen.findAllByText(price("EGP 349")))[0]).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose Test starter" })).toHaveAttribute("href", "/accounts/a1/billing/customize?plan=starter&period=month_1");
    fireEvent.click(screen.getByRole("button", { name: "12 months" }));
    expect(screen.getByText(price("EGP 3,490"))).toBeInTheDocument();
    // 3,490 for 12 months against 12 × 349 saves 16%; team's 8,388 saves nothing, so it says nothing.
    expect(screen.getAllByText(/^Save/).map((el) => el.textContent)).toEqual(["Save 16%"]);
    expect(screen.getByRole("link", { name: "Choose Test team" })).toHaveAttribute("href", "/accounts/a1/billing/customize?plan=team&period=month_12");
    // No steppers on the cards: adding happens on the next page.
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  });

  it("takes along what was added before another package was looked for", async () => {
    serve();
    await renderWithRouter(<PlansPage accountId="a1" chosen={{ packageKey: "starter", period: "month_12", workspaces: 2, creditBlocks: 1 }} />, path);
    expect(await screen.findByRole("link", { name: "Choose Test team" })).toHaveAttribute("href", "/accounts/a1/billing/customize?plan=team&period=month_12&workspaces=2&blocks=1");
  });

  it("lists everything each package includes, from its own options, storage as a size", async () => {
    const [first] = packages.packages;
    serve(null, {}, { ...packages, packages: [{ ...first, includesOwnDomain: true, customDesigns: 2, rollover: { enabled: true, cap: 2_000 }, limits: { ...first!.limits, storageMb: { unlimited: false, max: 5_120 } } }] });
    await renderWithRouter(<PlansPage accountId="a1" />, path);

    const list = await screen.findByRole("list", { name: "What's included" });
    // A long list shows its first lines; the rest open in place.
    expect(list.querySelectorAll("li")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Show all 9" }));
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
    expect([...list.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
      "Going live on social: connect your accounts and post",
      "Store websites included: 1",
      "Your store at your own domain",
      "Free custom designs: 2",
      "People: 3",
      "Workspaces: 1",
      "AI credits each month: Unlimited",
      "Unused credits carry over, up to 2,000",
      "Storage: 5 GB",
    ]);
  });

  it("with four packages of more than one kind, they can be narrowed to a kind", async () => {
    const of = (id: string, kind: string) => ({ ...packages.packages[0], id, key: id, kind, name: { en: `Plan ${id}`, ar: `Plan ${id}` } });
    serve(null, {}, { ...packages, packages: [of("p1", "marketing"), of("p2", "marketing"), of("p3", "website"), of("p4", "bundle")] });
    await renderWithRouter(<PlansPage accountId="a1" />, path);

    expect(await screen.findAllByRole("heading", { level: 2 })).toHaveLength(4);
    const kinds = screen.getByRole("group", { name: "Kind of plan" });
    expect([...kinds.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["All", "Marketing", "Store", "Marketing and store"]);
    fireEvent.click(screen.getByRole("button", { name: "Store" }));
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Plan p3"]);
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(4);
  });

  it("marks the live plan, which leads to customising it as it is; another leads there as a change", async () => {
    serve(activeSubscription);
    await renderWithRouter(<PlansPage accountId="a1" />, path);
    expect(await screen.findByText("Your plan")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Customize your plan" })).toHaveAttribute("href", "/accounts/a1/billing/customize");
    expect(screen.getByRole("link", { name: "Choose Test team" })).toHaveAttribute("href", "/accounts/a1/billing/customize?plan=team&period=month_1");
  });

  it.each([
    ["a first payment is waiting", { ...activeSubscription, status: "pending_payment", currentPeriod: null }, {}, /Your first payment isn't confirmed yet/],
    ["the next period is paid", { ...activeSubscription, nextPeriod: "paid" }, {}, "Your plan stays as it is until the paid period starts."],
    ["the plan is ending", { ...activeSubscription, cancelAtPeriodEnd: true }, {}, /Your plan is set to end/],
    ["new subscriptions are closed", null, { subscriptionsOpen: false }, "New subscriptions are paused for now. Try again later."],
    ["payments are off", null, { paymentsOpen: false }, "We can't take payments right now. Try again later."],
  ])("offers nothing and says why while %s", async (_, subscription, extra, text) => {
    serve(subscription, extra);
    await renderWithRouter(<PlansPage accountId="a1" />, path);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Choose/ })).not.toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    serve();
    await renderWithRouter(<PlansPage accountId="a1" />, path);
    expect(await screen.findByRole("link", { name: "اختار اختبار starter" })).toBeInTheDocument();
  });
});
