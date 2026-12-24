import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flagsOn } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { activeSubscription, packages, quote, state } from "../../shared/billing.fixtures";
import { PlansPage } from "./plans.page";

const path = "/accounts/a1/billing/plans";
/** A price line: the amount, then "per month" or similar in its own span. */
const price = (text: string) => (_: string, el: Element | null) =>
  el?.tagName === "P" && (el.textContent ?? "").startsWith(text);
const egp = (amount: string) => `EGP${" "}${amount}`;

/** The pay button once the API's quote is in: it waits for the total it will charge. */
const pay = async (name: string | RegExp) => {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
};
const QUOTE = "POST /v1/accounts/a1/subscription/quote";
const two = [
  { id: "w1", name: "Test Business 1", stays: true },
  { id: "w2", name: "Second shop", stays: false },
];

describe("PlansPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the prices per period with the saving, and subscribes after confirming the test payment", async () => {
    const onDone = vi.fn();
    const requests = mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () => ok(packages),
      "POST /v1/accounts/a1/subscription": () => ok(activeSubscription, 201),
      [QUOTE]: () => ok(quote({ period: "month_12", planAmount: 349_000, total: 349_000 })),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    await renderWithRouter(<PlansPage accountId="a1" onDone={onDone} />, path);
    expect((await screen.findAllByText(price(egp("349"))))[0]).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "12 months" }));
    expect(screen.getByText(price(egp("3,490")))).toBeInTheDocument();
    // 3,490 for 12 months against 12 × 349 saves 16%; team's 8,388 saves nothing, so it says nothing.
    expect(screen.getAllByText(/^Save/).map((el) => el.textContent)).toEqual(["Save 16%"]);

    fireEvent.click(screen.getAllByRole("button", { name: "Subscribe" })[0]!);
    expect(screen.getByText("This is a test payment: no money is taken.")).toBeInTheDocument();
    expect(screen.getByText("Prices include VAT.")).toBeInTheDocument();
    fireEvent.click(await pay(`Pay ${egp("3,490")}`));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    const sent = await requests
      .find((r) => r.method === "POST" && r.url.endsWith("/subscription"))!
      .json();
    expect(sent).toMatchObject({ packageId: packages.packages[0]!.id, period: "month_12" });
    expect(sent.lines).toBeUndefined();
    expect(sent.startKey).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("lists everything each package includes, from its own options", async () => {
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () =>
        ok({ ...packages, packages: [{ ...packages.packages[0], includesOwnDomain: true, customDesigns: 2, rollover: { enabled: true, cap: 200 } }] }),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    renderWithRouter(<PlansPage accountId="a1" onDone={vi.fn()} />, path);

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
      "Unused credits carry over, up to 200",
      "Storage (MB): 1024",
    ]);
  });

  it("with four packages of more than one kind, they can be narrowed to a kind", async () => {
    const of = (id: string, kind: string) => ({ ...packages.packages[0], id, key: id, kind, name: { en: `Plan ${id}`, ar: `Plan ${id}` } });
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () => ok({ ...packages, packages: [of("p1", "marketing"), of("p2", "marketing"), of("p3", "website"), of("p4", "bundle")] }),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    renderWithRouter(<PlansPage accountId="a1" onDone={vi.fn()} />, path);

    expect(await screen.findAllByRole("heading", { level: 2 })).toHaveLength(4);
    const kinds = screen.getByRole("group", { name: "Kind of plan" });
    expect([...kinds.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["All", "Marketing", "Store", "Marketing and store"]);
    fireEvent.click(screen.getByRole("button", { name: "Store" }));
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Plan p3"]);
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(4);
  });

  it("opens paying for the package chosen on the landing, at its period; one not on sale opens nothing", async () => {
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () => ok(packages),
      [QUOTE]: () => ok(quote({ period: "month_12", planAmount: 838_800, total: 838_800 })),
    });
    const { unmount } = await renderWithRouter(
      <PlansPage
        accountId="a1"
        chosen={{ packageKey: "team", period: "month_12" }}
        onDone={vi.fn()}
      />,
      path,
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Test team");
    expect(screen.getByRole("button", { name: "12 months", hidden: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await pay(`Pay ${egp("8,388")}`)).toBeInTheDocument();
    unmount();

    // A period the package is not sold for: the page shows it, and no dialog opens.
    await renderWithRouter(
      <PlansPage
        accountId="a1"
        chosen={{ packageKey: "team", period: "month_3" }}
        onDone={vi.fn()}
      />,
      path,
    );
    expect((await screen.findAllByRole("button", { name: "Subscribe" })).length).toBeGreaterThan(0);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows why a payment was refused, in Arabic, and keeps the dialog open", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () => ok(packages),
      "POST /v1/accounts/a1/subscription": () => apiError(402, "payment_failed"),
      [QUOTE]: () => ok(quote()),
    });
    await renderWithRouter(<PlansPage accountId="a1" onDone={vi.fn()} />, path);
    fireEvent.click((await screen.findAllByRole("button", { name: "اشترك" }))[0]!);
    fireEvent.click(await pay(/^ادفع/));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("pays again with a new start key after a failed payment, so the retry is a new attempt", async () => {
    let calls = 0;
    const requests = mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () => ok(packages),
      "POST /v1/accounts/a1/subscription": () =>
        ++calls === 1 ? apiError(402, "payment_failed") : apiError(503, "payments_unavailable"),
      [QUOTE]: () => ok(quote()),
    });
    await renderWithRouter(<PlansPage accountId="a1" onDone={vi.fn()} />, path);
    fireEvent.click((await screen.findAllByRole("button", { name: "Subscribe" }))[0]!);
    fireEvent.click(await pay(/^Pay/));
    await screen.findByRole("alert");
    fireEvent.click(await pay(/^Pay/));
    await waitFor(() => expect(calls).toBe(2));
    fireEvent.click(await pay(/^Pay/));
    await waitFor(() => expect(calls).toBe(3));
    const keys = await Promise.all(
      requests
        .filter((r) => r.method === "POST" && r.url.endsWith("/subscription"))
        .map(async (r) => ((await r.json()) as { startKey: string }).startKey),
    );
    // A new key after payment_failed; the same key again after any other error.
    expect(keys[1]).not.toBe(keys[0]);
    expect(keys[2]).toBe(keys[1]);
  });

  it("says a first payment is still waiting, and offers no plan to buy meanwhile", async () => {
    mockApi({
      "GET /v1/accounts/a1/subscription": () =>
        ok(state({ ...activeSubscription, status: "pending_payment", currentPeriod: null })),
      "GET /v1/packages": () => ok(packages),
    });
    await renderWithRouter(<PlansPage accountId="a1" onDone={vi.fn()} />, path);
    expect(
      await screen.findByText(/Your first payment isn't confirmed yet/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Subscribe" })).not.toBeInTheDocument();
  });

  it("adds extra workspaces to a first purchase: the API's total, who stays, and what is sent", async () => {
    const onDone = vi.fn();
    const requests = mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () => ok(packages),
      "GET /v1/flags": () => ok(flagsOn),
      "POST /v1/accounts/a1/subscription": () => ok(activeSubscription, 201),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
      [QUOTE]: async (request) => {
        const body = (await request.json()) as { lines?: { workspaces: number } };
        return body.lines?.workspaces
          ? ok(
              quote({
                total: 44_800,
                lines: [
                  {
                    feature: "workspaces",
                    amount: 9_900,
                    monthlyPrice: 9_900,
                    days: null,
                    workspaceName: "Second shop",
                  },
                ],
                workspaces: two.map((w) => ({ ...w, stays: true })),
              }),
            )
          : ok(quote({ slotsToKeepAll: 1, workspaces: two }));
      },
    });
    await renderWithRouter(<PlansPage accountId="a1" onDone={onDone} />, path);
    fireEvent.click((await screen.findAllByRole("button", { name: "Subscribe" }))[0]!);
    // Before the quote: a loader, and nothing to pay yet.
    expect(screen.getByText("Working out the total…")).toBeInTheDocument();
    expect(
      await screen.findByText("You have 2 workspaces. This plan covers 1. Add 1 to keep them all."),
    ).toBeInTheDocument();
    expect(screen.getByText("Locked when you pay. Nothing is deleted.")).toBeInTheDocument();
    // The website line shows with its flag on.
    expect(screen.getByLabelText("Websites")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Extra workspaces"), { target: { value: "1" } });
    fireEvent.click(await pay(`Pay ${egp("448")}`));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    const sent = await requests
      .find((r) => r.method === "POST" && r.url.endsWith("/subscription"))!
      .json();
    expect(sent).toMatchObject({ period: "month_1", lines: { workspaces: 1, websites: 0 } });
  });

  it("keeps the workspace the owner ticks, and hides the website line while its flag is off", async () => {
    const requests = mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () => ok(packages),
      "GET /v1/flags": () => ok({ ...flagsOn, sites: false }),
      [QUOTE]: async (request) => {
        const body = (await request.json()) as { keepWorkspaceIds?: string[] };
        const kept = body.keepWorkspaceIds ?? ["w1"];
        return ok(
          quote({
            slotsToKeepAll: 1,
            workspaces: two.map((w) => ({ ...w, stays: kept.includes(w.id) })),
          }),
        );
      },
    });
    await renderWithRouter(<PlansPage accountId="a1" onDone={vi.fn()} />, path);
    fireEvent.click((await screen.findAllByRole("button", { name: "Subscribe" }))[0]!);
    const first = await screen.findByRole("checkbox", { name: "Test Business 1" });
    expect(first).toBeChecked();
    expect(screen.queryByLabelText("Websites")).not.toBeInTheDocument();
    fireEvent.click(first);
    await waitFor(() => expect(first).not.toBeChecked());
    fireEvent.click(screen.getByRole("checkbox", { name: "Second shop" }));
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: "Second shop" })).toBeChecked(),
    );
    const asked = await Promise.all(
      requests.filter((r) => r.url.endsWith("/quote")).map((r) => r.json()),
    );
    expect(asked.at(-1)).toMatchObject({ keepWorkspaceIds: ["w2"] });
  });

  it("says why the total could not be worked out, with a way to try again", async () => {
    let fail = true;
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/packages": () => ok(packages),
      [QUOTE]: () => (fail ? apiError(403, "forbidden") : ok(quote())),
    });
    await renderWithRouter(<PlansPage accountId="a1" onDone={vi.fn()} />, path);
    fireEvent.click((await screen.findAllByRole("button", { name: "Subscribe" }))[0]!);
    const retry = await screen.findByRole("button", { name: "Try again" });
    fail = false;
    fireEvent.click(retry);
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument(),
    );
  });

  it("switches at renewal while a plan is live, and marks the current one", async () => {
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state()),
      "GET /v1/packages": () => ok(packages),
    });
    await renderWithRouter(<PlansPage accountId="a1" onDone={vi.fn()} />, path);
    expect(await screen.findByText("Your plan")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Switch at renewal" }));
    expect(
      screen.getByText(/From February 5, 2026, your plan renews as Test team/),
    ).toBeInTheDocument();
  });

  it("says new subscriptions are paused while the flag is off", async () => {
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(null, { subscriptionsOpen: false })),
      "GET /v1/packages": () => ok(packages),
    });
    await renderWithRouter(<PlansPage accountId="a1" onDone={vi.fn()} />, path);
    expect(
      await screen.findByText("New subscriptions are paused for now. Try again later."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Subscribe" })).not.toBeInTheDocument();
  });
});
