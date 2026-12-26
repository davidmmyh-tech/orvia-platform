import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { flagsOn } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { activeSubscription, betterDeal, changeQuote, lines, packages, quote, renewal, slot, state } from "../../shared/billing.fixtures";
import { CustomizePage } from "./customize.page";

const path = "/accounts/a1/billing/customize";
const egp = (amount: string) => new RegExp(`EGP\\s${amount}`);
const STARTER: ChosenPlan = { packageKey: "starter", period: "month_1" };
/** The first package offering every extra: a workspace at 99, a website at 49, 500 credits at 49. */
const withExtras = {
  ...packages,
  packages: [
    { ...packages.packages[0], extras: { workspaces: { monthlyPrice: 9_900, max: 50 }, websites: { monthlyPrice: 4_900, max: 50 }, aiCredits: { monthlyPrice: 4_900, credits: 500, max: 50 } } },
    packages.packages[1],
  ],
};
type Handlers = Parameters<typeof mockApi>[0];

/** The page with its address: what it asks to change comes back to it. */
function Page({ chosen: first, review = false, isOwner = true, onDone = () => undefined }: { chosen?: ChosenPlan; review?: boolean; isOwner?: boolean; onDone?: (done?: { bought: boolean; saved: boolean }) => void }) {
  const [chosen, setChosen] = useState(first);
  const [reviewing, setReviewing] = useState(review);
  return <CustomizePage accountId="a1" isOwner={isOwner} chosen={chosen} review={reviewing} onChange={setChosen} onEdit={() => setReviewing(false)} onDone={onDone} />;
}
const press = (label: string, name = "One more") => fireEvent.click(within(screen.getByRole("spinbutton", { name: label }).parentElement!).getByRole("button", { name }));
const summary = (title: string) => within(screen.getByRole("region", { name: title }));

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("customising a first plan", () => {
  const line = (feature: string, amount: number, credits: number | null) => ({ feature, amount, monthlyPrice: amount, credits, days: null, workspaceName: null });
  /** The API's answer for what was asked: a line per place and per block, and the total. */
  const answer = async (request: Request) => {
    const { lines: asked, period } = (await request.json()) as { period: string; lines?: Record<"workspaces" | "websites" | "aiCredits", number> };
    const all = [
      ...Array.from({ length: asked?.workspaces ?? 0 }, () => line("workspaces", 9_900, null)),
      ...Array.from({ length: asked?.websites ?? 0 }, () => line("websites", 4_900, null)),
      ...Array.from({ length: asked?.aiCredits ?? 0 }, () => line("aiCredits", 4_900, 500)),
    ];
    const planAmount = period === "month_12" ? 349_000 : 34_900;
    return ok(quote({ period, planAmount, lines: all, total: planAmount + all.reduce((sum, each) => sum + each.amount, 0), offers: [] }));
  };
  const serve = (extra: Handlers = {}) =>
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () => ok(withExtras),
      "POST /v1/accounts/a1/subscription/quote": answer,
      "PUT /v1/accounts/a1/chosen-plan": () => ok({ chosen: null }),
      "POST /v1/accounts/a1/subscription": () => ok(activeSubscription, 201),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
      ...extra,
    });
  const pay = async (name: string | RegExp = /^Pay EGP/) => {
    const button = await screen.findByRole("button", { name });
    await waitFor(() => expect(button).toBeEnabled());
    return button;
  };

  it("adds in real amounts, shows the API's total with its parts, and makes one payment for all of it", async () => {
    const onDone = vi.fn();
    const requests = serve();
    await renderWithRouter(<Page chosen={STARTER} onDone={onDone} />, path);
    expect(await pay(egp("349"))).toBeInTheDocument();
    // Nothing added: no line for it, anywhere.
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
    expect(screen.queryByText(/block/i)).not.toBeInTheDocument();
    expect(screen.getByText(/^EGP\s49 a month for each 500 credits$/)).toBeInTheDocument();

    press("Extra workspaces");
    press("Extra monthly credits");
    press("Extra monthly credits");
    expect(screen.getByRole("spinbutton", { name: "Extra monthly credits" })).toHaveValue("1,000");
    fireEvent.click(await pay(egp("546")));
    const today = summary("Today");
    expect(today.getByText("+1 workspace").nextElementSibling).toHaveTextContent(egp("99"));
    expect(today.getByText("+1,000 credits a month").nextElementSibling).toHaveTextContent(egp("98"));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith());
    const sent = await requests.find((r) => r.method === "POST" && r.url.endsWith("/subscription"))!.json();
    expect(sent).toMatchObject({ period: "month_1", lines: { workspaces: 1, websites: 0, aiCredits: 2 }, startKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    // The app sends a choice, never an amount.
    expect(JSON.stringify(sent)).not.toMatch(/amount|total|price/i);
  });

  it("changes the period here, and keeps the choice for later once it has settled", async () => {
    const requests = serve();
    await renderWithRouter(<Page chosen={STARTER} />, path);
    await pay();
    press("Websites");
    fireEvent.click(screen.getByRole("button", { name: "12 months" }));
    expect(await pay(egp("3,539"))).toBeInTheDocument();
    await waitFor(() => expect(requests.filter((r) => r.method === "PUT")).toHaveLength(1), { timeout: 3_000 });
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ packageKey: "starter", period: "month_12", workspaces: 0, websites: 1, creditBlocks: 0 });
  });

  it("after the landing: the step, what was chosen and one button to pay; Change opens the choices", async () => {
    serve();
    await renderWithRouter(<Page chosen={{ ...STARTER, workspaces: 1, creditBlocks: 1 }} review />, path);
    expect(await pay(egp("497"))).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Pay for your plan" })).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Getting your plan" })).getByText("Pay").closest("li")).toHaveAttribute("aria-current", "step");
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByRole("spinbutton", { name: "Extra workspaces" })).toHaveValue("1");
  });

  it("offers a package that gives the same for less, as the API found it, and takes it with nothing added", async () => {
    const requests = serve({
      "POST /v1/accounts/a1/subscription/quote": async (request) => {
        const { packageId } = (await request.json()) as { packageId: string };
        return ok(quote(packageId === betterDeal.packageId ? { total: 69_900, planAmount: 69_900 } : { total: 94_500, betterDeal }));
      },
    });
    await renderWithRouter(<Page chosen={{ ...STARTER, workspaces: 2 }} />, path);
    expect(await screen.findByText(/^Test team gives you at least the same, for EGP\s246 less$/)).toBeInTheDocument();
    expect(screen.getByText("People: 5 instead of 3")).toBeInTheDocument();
    expect(screen.getByText("Storage: 5 GB instead of 1 GB")).toBeInTheDocument();
    expect(screen.getByText("AI credits a month: Unlimited instead of 1,500")).toBeInTheDocument();
    expect(screen.getByText("Your store at your own domain")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choose Test team" }));
    expect(await pay(egp("699"))).toBeInTheDocument();
    expect(await requests.filter((r) => r.url.endsWith("/quote")).at(-1)!.json()).toEqual({ packageId: betterDeal.packageId, period: "month_1" });
  });

  it("says by name which workspaces are locked, and keeps the ones the owner ticks", async () => {
    const two = [
      { id: "w1", name: "Test Business 1" },
      { id: "w2", name: "Second shop" },
    ];
    const requests = serve({
      "POST /v1/accounts/a1/subscription/quote": async (request) => {
        const kept = ((await request.json()) as { keepWorkspaceIds?: string[] }).keepWorkspaceIds ?? ["w1"];
        return ok(quote({ slotsToKeepAll: 1, workspaces: two.map((w) => ({ ...w, stays: kept.includes(w.id) })) }));
      },
    });
    await renderWithRouter(<Page chosen={STARTER} />, path);
    const first = await screen.findByRole("checkbox", { name: "Test Business 1" });
    expect(screen.getByText("Add 1 to keep them all.")).toBeInTheDocument();
    expect(screen.getByText("Locked when you pay. Nothing is deleted.")).toBeInTheDocument();
    fireEvent.click(first);
    await waitFor(() => expect(first).not.toBeChecked());
    fireEvent.click(screen.getByRole("checkbox", { name: "Second shop" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Second shop" })).toBeChecked());
    expect(await requests.filter((r) => r.url.endsWith("/quote")).at(-1)!.json()).toMatchObject({ keepWorkspaceIds: ["w2"] });
  });

  it("never offers to pay an amount that could not be worked out, and tries again", async () => {
    let fail = true;
    serve({ "POST /v1/accounts/a1/subscription/quote": (request) => (fail ? apiError(403, "add_ons_closed") : answer(request)) });
    await renderWithRouter(<Page chosen={STARTER} />, path);
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("button", { name: "Working out the total…" })).toBeDisabled();
    fail = false;
    fireEvent.click(retry);
    expect(await pay(egp("349"))).toBeInTheDocument();
  });

  it("pays again with a new key only after a failed payment, and says why it was refused, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    let calls = 0;
    const requests = serve({ "POST /v1/accounts/a1/subscription": () => (++calls === 1 ? apiError(402, "payment_failed") : apiError(503, "payments_unavailable")) });
    await renderWithRouter(<Page chosen={STARTER} />, path);
    for (const count of [1, 2, 3]) {
      fireEvent.click(await pay(/^ادفع/));
      await waitFor(() => expect(calls).toBe(count));
      expect(await screen.findByText(count === 1 ? /^الدفع ما تمّش/ : "الدفع مش متاح دلوقتي. جرّب تاني بعدين.")).toBeInTheDocument();
    }
    const starts = requests.filter((r) => r.method === "POST" && r.url.endsWith("/subscription"));
    const keys = await Promise.all(starts.map(async (r) => ((await r.json()) as { startKey: string }).startKey));
    expect(keys[1]).not.toBe(keys[0]);
    expect(keys[2]).toBe(keys[1]);
  });

  it.each([
    ["with nothing chosen", undefined, {}, "Choose a plan first, then add to it here."],
    ["for a package that is not on sale", { packageKey: "gone", period: "month_1" } as ChosenPlan, {}, /That plan isn't on sale for this period/],
    ["for a period it is not sold for", { packageKey: "starter", period: "month_3" } as ChosenPlan, {}, /That plan isn't on sale for this period/],
    ["while subscriptions are closed", STARTER, { subscriptionsOpen: false }, "New subscriptions are paused for now. Try again later."],
    ["while payments are off", STARTER, { paymentsOpen: false }, "We can't take payments right now. Try again later."],
  ])("says why nothing can be bought %s", async (_, chosen, extra, text) => {
    serve({ "GET /v1/accounts/a1/subscription": () => ok(state(null, extra)) });
    await renderWithRouter(<Page chosen={chosen} review />, path);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Pay/ })).not.toBeInTheDocument();
  });

  it("tells someone else in the account that the owner pays, and lets them ask", async () => {
    serve();
    await renderWithRouter(<Page chosen={STARTER} isOwner={false} />, path);
    expect(await screen.findByText("The account's owner chooses the plan and pays for it.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask the owner" })).toBeInTheDocument();
  });
});

describe("customising a live plan", () => {
  const credits = (next: number, extra: object = {}) => ({ now: { blocks: 1, credits: 500 }, next, offer: { monthlyPrice: 4_900, amount: 4_900, credits: 500 }, max: 50, unavailable: null, ...extra });
  type Asked = { packageId?: string; workspaces?: number; websites?: number; aiCredits?: number };
  let current: object;
  let subscription: object;
  beforeEach(() => {
    current = lines(true, { slots: [slot()], renewal: renewal(), credits: credits(1) });
    subscription = activeSubscription;
  });
  /** What the API would answer: 49.50 today for each place added, and the next payment with everything in it. */
  const answer = async (request: Request) => {
    const asked = (await request.json()) as Asked;
    const added = (feature: "workspaces" | "websites") => (asked[feature] ? [{ feature, count: asked[feature], amount: asked[feature] * 4_950 }] : []);
    const today = [...added("workspaces"), ...added("websites")];
    const total = today.reduce((sum, each) => sum + each.amount, 0);
    return ok(
      changeQuote({
        today: { total, days: total ? 15 : null, lines: today },
        next: renewal({ total: 44_800 + 2 * total + 4_900 * ((asked.aiCredits ?? 1) - 1) }),
        credits: { blocks: asked.aiCredits ?? 1, offer: { monthlyPrice: 4_900, amount: 4_900, credits: 500 }, unavailable: null },
      }),
    );
  };
  const serve = (extra: Handlers = {}) =>
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(subscription)),
      "GET /v1/packages": () => ok(withExtras),
      "GET /v1/accounts/a1/lines": () => ok(current),
      "GET /v1/flags": () => ok(flagsOn),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
      "POST /v1/accounts/a1/subscription/change-quote": answer,
      ...extra,
    });
  const saveButton = () => screen.getByRole("button", { name: /^(Save changes|Pay EGP)/ });

  it("starts from what the plan has: nothing to pay today, the next payment line by line, nothing to save", async () => {
    serve();
    await renderWithRouter(<Page />, path);
    expect(await screen.findByText("Nothing to pay today.")).toBeInTheDocument();
    const next = summary("By February 1, 2026");
    expect(next.getByText("Test starter, 1 month").nextElementSibling).toHaveTextContent(egp("349"));
    expect(next.getByText(/Second shop/).closest("dt")!.nextElementSibling).toHaveTextContent(egp("99"));
    expect(next.getByText("Total").nextElementSibling).toHaveTextContent(egp("448"));
    expect(saveButton()).toBeDisabled();
    // A place already paid for is given up by name, not by a number.
    const workspaces = await screen.findByRole("spinbutton", { name: "Extra workspaces" });
    expect(workspaces).toHaveValue("1");
    expect(workspaces).toHaveAttribute("aria-valuemin", "1");
    expect(screen.getByText(/You have 1 extra now/)).toBeInTheDocument();
    expect(screen.getByText(/A change starts on February 5, 2026, with your next payment/)).toBeInTheDocument();
  });

  it("pays today for places alone: one payment, apart from the next one", async () => {
    const onDone = vi.fn();
    const requests = serve({ "POST /v1/accounts/a1/lines": () => ok({ status: "succeeded", paymentId: "p9", checkoutUrl: null, slots: [] }, 201) });
    await renderWithRouter(<Page onDone={onDone} />, path);
    await screen.findByText("Nothing to pay today.");
    await screen.findByRole("spinbutton", { name: "Websites" });
    press("Extra workspaces");
    press("Extra workspaces");
    press("Websites");
    expect(await screen.findByRole("button", { name: /^Pay EGP\s148.50$/ })).toBeInTheDocument();
    const today = summary("Today");
    expect(today.getByText("+2 workspaces, for the days left: 15").nextElementSibling).toHaveTextContent(egp("99"));
    expect(today.getByText("+1 website, for the days left: 15")).toBeInTheDocument();
    expect(screen.getByText(/^Your next payment: EGP\s745, by February 1, 2026\.$/)).toBeInTheDocument();
    await waitFor(() => expect(saveButton()).toBeEnabled());
    fireEvent.click(saveButton());
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ bought: true, saved: false }));
    const changes = requests.filter((r) => (r.method === "POST" || r.method === "PUT") && !r.url.endsWith("change-quote"));
    expect(changes).toHaveLength(1);
    expect(await changes[0]!.json()).toEqual({ workspaces: 2, websites: 1, purchaseKey: expect.any(String) });
  });

  it("saves the package and the credits for the next period with nothing paid today", async () => {
    const onDone = vi.fn();
    const requests = serve({ "PUT /v1/accounts/a1/subscription/scheduled-change": () => ok(activeSubscription), "PUT /v1/accounts/a1/next-credits": () => ok(current) });
    await renderWithRouter(<Page chosen={{ packageKey: "team", period: "month_12", creditBlocks: 3 }} onDone={onDone} />, path);
    expect(await screen.findByText("Test team starts on February 5, 2026, with your next payment. Nothing changes before then.")).toBeInTheDocument();
    expect(await screen.findByText("Nothing to pay today.")).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Extra monthly credits" })).toHaveValue("1,500");
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(saveButton()).toHaveTextContent("Save changes");
    fireEvent.click(saveButton());
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ bought: false, saved: true }));
    const puts = await Promise.all(requests.filter((r) => r.method === "PUT").map((r) => r.json()));
    expect(puts).toEqual([{ packageId: packages.packages[1]!.id, period: "month_12" }, { blocks: 3 }]);
  });

  it("says what was saved when the payment for the rest is refused, and keeps the rest picked", async () => {
    const requests = serve({
      "PUT /v1/accounts/a1/next-credits": () => {
        current = lines(true, { slots: [slot()], renewal: renewal(), credits: credits(2) });
        return ok(current);
      },
      "POST /v1/accounts/a1/lines": () => apiError(402, "payment_failed"),
    });
    await renderWithRouter(<Page />, path);
    await screen.findByText("Nothing to pay today.");
    press("Extra monthly credits");
    press("Extra workspaces");
    await waitFor(() => expect(saveButton()).toBeEnabled());
    fireEvent.click(saveButton());
    expect(await screen.findByText(/^What starts with your next payment is saved\. The rest is not:/)).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Extra workspaces" })).toHaveValue("2");
    // Paying again asks for the payment alone, with the same key.
    await waitFor(() => expect(saveButton()).toBeEnabled());
    fireEvent.click(saveButton());
    const buys = () => requests.filter((r) => r.method === "POST" && r.url.endsWith("/lines"));
    await waitFor(() => expect(buys()).toHaveLength(2));
    expect(requests.filter((r) => r.method === "PUT")).toHaveLength(1);
    const keys = await Promise.all(buys().map(async (r) => ((await r.json()) as { purchaseKey: string }).purchaseKey));
    expect(keys[1]).toBe(keys[0]);
  });

  it("gives a workspace up by name, saved at once, and says it will be locked", async () => {
    const [first, second] = renewal().workspaces;
    const dropped = renewal({ total: 34_900, lines: [], workspaces: [first, { ...second, keep: false, stays: false }] });
    let kept = true;
    const requests = serve({
      "PUT /v1/accounts/a1/renewal-list": () => {
        kept = false;
        current = lines(true, { slots: [slot({ renews: false })], renewal: dropped, credits: credits(1) });
        return ok(current);
      },
      "POST /v1/accounts/a1/subscription/change-quote": () => ok(changeQuote({ next: kept ? renewal() : dropped })),
    });
    await renderWithRouter(<Page />, path);
    fireEvent.click(await screen.findByRole("switch", { name: "Second shop" }));
    expect(await screen.findByText("Locked on February 1, 2026")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Second shop" })).not.toBeChecked();
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ workspaces: [{ workspaceId: "w2", keep: false, keepWebsite: true }] });
    expect(summary("By February 1, 2026").getByText("Total").nextElementSibling).toHaveTextContent(egp("349"));
  });

  it("a tick the API refuses goes back, and says why", async () => {
    serve({ "PUT /v1/accounts/a1/renewal-list": () => apiError(409, "subscription_state_invalid") });
    await renderWithRouter(<Page />, path);
    fireEvent.click(await screen.findByRole("switch", { name: "Second shop" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("switch", { name: "Second shop" })).toBeChecked());
  });

  it("keeps what is not on sale off the page, with the websites while their flag is off", async () => {
    current = lines(true, { open: false, renewal: renewal(), credits: credits(0, { now: { blocks: 0, credits: 0 } }) });
    serve({ "GET /v1/flags": () => ok({ ...flagsOn, sites: false }) });
    await renderWithRouter(<Page />, path);
    await screen.findByText("Nothing to pay today.");
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
    expect(screen.queryByText("Website on")).not.toBeInTheDocument();
  });

  it.each([
    ["the next period is paid", { nextPeriod: "paid" }, /^Your next period is paid, so your plan stays as it is until it starts on February 5, 2026/],
    ["its payment is waiting", { nextPeriod: "pending" }, /^The payment for your next period, from February 5, 2026, is waiting/],
    ["it is ending", { cancelAtPeriodEnd: true }, /^Your plan is set to end/],
    ["the first payment is waiting", { status: "pending_payment", currentPeriod: null, checkoutUrl: "https://pay.example.test/c/1" }, /^Your first payment isn't confirmed yet/],
  ])("changes nothing while %s, and says so", async (_, extra, text) => {
    subscription = { ...activeSubscription, ...extra };
    serve();
    await renderWithRouter(<Page chosen={{ packageKey: "team", period: "month_1" }} review />, path);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Save|Pay)/ })).not.toBeInTheDocument();
    if ("checkoutUrl" in extra) expect(screen.getByRole("link", { name: "Continue paying" })).toHaveAttribute("href", "https://pay.example.test/c/1");
  });

  it("works in Arabic, credits said as credits", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    serve();
    await renderWithRouter(<Page />, path);
    expect(await screen.findByText("مش هتدفع حاجة النهارده.")).toBeInTheDocument();
    press("مساحات عمل زيادة", "زوّد واحدة");
    expect(await screen.findByText("مساحة عمل زيادة، عن الأيام اللي فاضلة: 15")).toBeInTheDocument();
    press("رصيد زيادة كل شهر", "زوّد واحدة");
    expect(await screen.findByText("500 رصيد زيادة كل شهر")).toBeInTheDocument();
    expect(screen.queryByText(/حزمة|وحدة/)).not.toBeInTheDocument();
  });
});
