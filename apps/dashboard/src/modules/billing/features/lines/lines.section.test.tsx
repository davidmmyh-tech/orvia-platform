import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flagsOn } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { lines, renewal, slot } from "../../shared/billing.fixtures";
import { LinesSection } from "./lines.section";

const LINES = "GET /v1/accounts/a1/lines";
const path = "/accounts/a1/billing";
const section = (isOwner = true, buy = false) => (
  <LinesSection accountId="a1" isOwner={isOwner} buy={buy} />
);
/** A reply the test releases when it chooses, to look at the screen while the call is on its way. */
function held<T>() {
  let release!: (reply: T) => void;
  const reply = new Promise<T>((resolve) => (release = resolve));
  return { reply, release };
}
const filled = (extra: object = {}) =>
  lines(true, { slots: [slot()], renewal: renewal(), ...extra });
const egp = (amount: string) => new RegExp(`EGP\\s${amount}`);

describe("LinesSection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then the slots, who uses each, and the next renewal line by line", async () => {
    mockApi({ [LINES]: () => ok(filled()) });
    await renderWithRouter(section(), path);
    expect(screen.getByText("Loading your workspaces…")).toBeInTheDocument();
    expect(await screen.findByText("Workspaces your plan covers: 2")).toBeInTheDocument();
    const slots = screen.getByText(/a month · paid until February 1, 2026/).closest("li")!;
    expect(within(slots).getByText("Second shop")).toBeInTheDocument();
    expect(within(slots).getByText("Renews")).toBeInTheDocument();
    expect(screen.getByText("Renewing on February 1, 2026")).toBeInTheDocument();
    expect(screen.getByText(egp("448"))).toBeInTheDocument();
    // The website line stays hidden until its flag is known to be on.
    expect(screen.queryByText("Websites")).not.toBeInTheDocument();
    expect(screen.queryByText("Website on")).not.toBeInTheDocument();
  });

  it("says what went wrong, with a way to try again", async () => {
    let fail = true;
    mockApi({ [LINES]: () => (fail ? apiError(403, "forbidden") : ok(filled())) });
    await renderWithRouter(section(), path);
    const retry = await screen.findByRole("button", { name: "Try again" });
    fail = false;
    fireEvent.click(retry);
    expect(await screen.findByText("Workspaces on your plan")).toBeInTheDocument();
  });

  it("shows nothing for an account with no plan and nothing bought", async () => {
    const offers = (lines(false).offers as object[]).map((o) => ({
      ...o,
      unavailable: "no_subscription",
    }));
    mockApi({ [LINES]: () => ok(lines(false, { offers })) });
    await renderWithRouter(section(), path);
    await waitFor(() =>
      expect(screen.queryByText("Loading your workspaces…")).not.toBeInTheDocument(),
    );
    expect(screen.queryByText("Workspaces on your plan")).not.toBeInTheDocument();
  });

  it("says why one more cannot be bought while the plan's payment is behind", async () => {
    const offers = (lines(false).offers as object[]).map((o) => ({
      ...o,
      unavailable: "past_due",
    }));
    mockApi({ [LINES]: () => ok(lines(false, { offers })) });
    await renderWithRouter(section(), path);
    expect(
      await screen.findByText(
        "Your last renewal payment didn't go through. Once it does, you can add more.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a workspace" })).not.toBeInTheDocument();
  });

  it("the owner buys one more slot: today's charge for the days left, sent once with a purchase key", async () => {
    const requests = mockApi({
      [LINES]: () => ok(lines()),
      "POST /v1/accounts/a1/lines": () =>
        ok(
          { status: "succeeded", paymentId: "p9", slot: slot({ usedBy: null }), checkoutUrl: null },
          201,
        ),
      "GET /v1/accounts/a1/subscription": () => apiError(401, "unauthorized"),
      "GET /v1/accounts/a1/payments": () => apiError(401, "unauthorized"),
      "GET /v1/accounts/a1/usage": () => apiError(401, "unauthorized"),
      "GET /v1/accounts/a1/add-ons": () => apiError(401, "unauthorized"),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    await renderWithRouter(section(true, true), path);
    // "Buy more" at the limit led here: the dialog is open on arrival.
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        /Today you pay EGP\s49\.50 for the 15 days left, until February 1, 2026\./,
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("This is a test payment: no money is taken."),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /^Pay/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const sent = await requests.find((r) => r.method === "POST")!.json();
    expect(sent.feature).toBe("workspaces");
    expect(sent.purchaseKey).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("keeps the dialog open and says why when the payment is refused", async () => {
    mockApi({
      [LINES]: () => ok(lines()),
      "POST /v1/accounts/a1/lines": () => apiError(402, "payment_failed"),
    });
    await renderWithRouter(section(), path);
    fireEvent.click(await screen.findByRole("button", { name: "Add a workspace" }));
    fireEvent.click(screen.getByRole("button", { name: /^Pay/ }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toBeInTheDocument();
  });

  it("a tick of the renewal list shows before the API answers, and goes back when it refuses", async () => {
    const answer = held<ReturnType<typeof apiError>>();
    const requests = mockApi({
      [LINES]: () => ok(filled()),
      "PUT /v1/accounts/a1/renewal-list": () => answer.reply,
    });
    await renderWithRouter(section(), path);
    const keep = await screen.findByRole("switch", { name: "Second shop" });
    expect(keep).toBeChecked();
    fireEvent.click(keep);
    await waitFor(() => expect(keep).not.toBeChecked());
    answer.release(apiError(409, "invalid_state"));
    await waitFor(() => expect(keep).toBeChecked());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    const sent = await requests.find((r) => r.method === "PUT")!.json();
    expect(sent).toEqual({ workspaces: [{ workspaceId: "w2", keep: false, keepWebsite: true }] });
  });

  it("tells a workspace that will not stay when it is locked", async () => {
    const data = renewal();
    data.workspaces[1] = { ...data.workspaces[1]!, keep: false, stays: false };
    mockApi({ [LINES]: () => ok(filled({ renewal: data })) });
    await renderWithRouter(section(), path);
    expect(await screen.findByText("Locked on February 1, 2026")).toBeInTheDocument();
  });

  it("the owner unlocks a locked workspace; a refusal says to add a workspace first", async () => {
    const locked = [{ id: "w3", name: "Third shop", lockedAt: "2026-01-01T09:00:00.000Z" }];
    let refuse = true;
    mockApi({
      [LINES]: () => ok(filled(refuse ? { locked } : {})),
      "POST /v1/accounts/a1/workspaces/w3/unlock": () =>
        refuse ? apiError(409, "limit_reached") : ok(filled()),
      "GET /v1/accounts/a1/subscription": () => apiError(401, "unauthorized"),
      "GET /v1/accounts/a1/payments": () => apiError(401, "unauthorized"),
      "GET /v1/accounts/a1/usage": () => apiError(401, "unauthorized"),
      "GET /v1/accounts/a1/add-ons": () => apiError(401, "unauthorized"),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    await renderWithRouter(section(), path);
    expect(await screen.findByText("Third shop")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    refuse = false;
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    await waitFor(() => expect(screen.queryByText("Locked workspaces")).not.toBeInTheDocument());
  });

  it("with no plan, says one workspace stays and a plan brings the others back; nothing to unlock", async () => {
    const locked = [{ id: "w3", name: "Third shop", lockedAt: "2026-01-01T09:00:00.000Z" }];
    const offers = (lines(false).offers as object[]).map((o) => ({
      ...o,
      unavailable: "no_subscription",
    }));
    mockApi({ [LINES]: () => ok(lines(false, { offers, locked })) });
    await renderWithRouter(section(), path);
    expect(await screen.findByText("Third shop")).toBeInTheDocument();
    expect(screen.getByText(/With no plan, one workspace stays in use\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Unlock" })).not.toBeInTheDocument();
  });

  it("someone who is not the owner reads the list and can change nothing", async () => {
    const locked = [{ id: "w3", name: "Third shop", lockedAt: "2026-01-01T09:00:00.000Z" }];
    mockApi({ [LINES]: () => ok(filled({ locked })) });
    await renderWithRouter(section(false), path);
    expect(await screen.findByRole("switch", { name: "Second shop" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Unlock" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a workspace" })).not.toBeInTheDocument();
    expect(screen.getByText(/The account's owner can unlock them\./)).toBeInTheDocument();
  });

  it("with websites open, shows the website line and switches a workspace's website on", async () => {
    const on = renewal();
    on.workspaces[1] = { ...on.workspaces[1]!, websiteOn: true, websiteStays: true };
    const requests = mockApi({
      [LINES]: () => ok(filled()),
      "GET /v1/flags": () => ok(flagsOn),
      "PUT /v1/accounts/a1/workspaces/w2/website": () => ok(filled({ renewal: on })),
    });
    await renderWithRouter(section(), path);
    expect(await screen.findByText("Websites your plan covers: 0")).toBeInTheDocument();
    const switches = screen.getAllByRole("switch", { name: "Website on" });
    fireEvent.click(switches[1]!);
    expect(
      await screen.findByRole("switch", { name: "Keep its website at renewal" }),
    ).toBeChecked();
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ on: true });
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [LINES]: () => ok(filled()) });
    await renderWithRouter(section(), path);
    expect(await screen.findByText("مساحات العمل في باقتك")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ضيف مساحة عمل" })).toBeInTheDocument();
    expect(screen.getByText("بتتجدد")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
