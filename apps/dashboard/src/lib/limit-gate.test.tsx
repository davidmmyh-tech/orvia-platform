import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { meAccount, meAddOns, meLines, meUsage } from "@/test/me-fixtures";
import { mockApi, ok, renderWithRouter } from "@/test/render";

const sale = (forSale?: string[]) =>
  mockApi({ "GET /v1/accounts/a1/add-ons": () => ok(meAddOns(forSale)) });
import { CreditsIndicator } from "./credits-indicator";
import { LimitGate } from "./limit-gate";

const atLimit = meUsage({
  features: [
    {
      feature: "users",
      limit: { unlimited: false, max: 3 },
      used: 3,
      overridden: false,
      addOns: 0,
      gifts: 0,
    },
  ],
});
const noPlan = meUsage({
  plan: "none",
  features: [
    {
      feature: "users",
      limit: { unlimited: false, max: 2 },
      used: 2,
      overridden: false,
      addOns: 0,
      gifts: 0,
    },
  ],
});
const gate = (account: ReturnType<typeof meAccount>, feature: "users" | "workspaces" = "users") => (
  <LimitGate account={account} feature={feature}>
    <button type="button">Invite someone</button>
  </LimitGate>
);

describe("LimitGate", () => {
  beforeEach(() => sale());
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("keeps the add button below the limit", async () => {
    await renderWithRouter(gate(meAccount()), "/");
    expect(await screen.findByRole("button", { name: "Invite someone" })).toBeInTheDocument();
  });

  it("at the limit, gives the owner Buy more, opening that add-on on the billing page", async () => {
    await renderWithRouter(gate(meAccount({ usage: atLimit })), "/");
    expect(await screen.findByRole("link", { name: "Buy more" })).toHaveAttribute(
      "href",
      "/accounts/a1/billing?buy=users",
    );
    expect(screen.queryByRole("button", { name: "Invite someone" })).not.toBeInTheDocument();
  });

  it("at the workspace limit, Buy more opens the slot on the billing page when one is on sale", async () => {
    mockApi({ "GET /v1/accounts/a1/lines": () => ok(meLines()) });
    const full = meUsage({
      features: [
        {
          feature: "workspaces",
          limit: { unlimited: false, max: 2 },
          used: 2,
          overridden: false,
          addOns: 0,
          gifts: 0,
        },
      ],
    });
    await renderWithRouter(gate(meAccount({ usage: full }), "workspaces"), "/");
    expect(await screen.findByRole("link", { name: "Buy more" })).toHaveAttribute(
      "href",
      "/accounts/a1/billing?buy=workspaces",
    );
  });

  it("at the limit, disables Buy more for the owner while it is not on sale, and says why", async () => {
    sale([]);
    await renderWithRouter(gate(meAccount({ usage: atLimit })), "/");
    expect(
      await screen.findByText(
        "Your plan's limit is reached, and buying more is not open right now.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buy more" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Buy more" })).not.toBeInTheDocument();
  });

  it("at the limit, tells an admin the owner can buy more", async () => {
    await renderWithRouter(gate(meAccount({ role: "admin", usage: atLimit })), "/");
    expect(await screen.findByRole("button", { name: "Buy more" })).toBeDisabled();
    expect(
      screen.getByText("Your plan's limit is reached. The account's owner can buy more."),
    ).toBeInTheDocument();
  });

  it("with no plan, sends the owner to choose one", async () => {
    await renderWithRouter(gate(meAccount({ plan: "none", usage: noPlan })), "/");
    expect(await screen.findByRole("link", { name: "Choose a plan" })).toHaveAttribute(
      "href",
      "/accounts/a1/billing/plans",
    );
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(gate(meAccount({ usage: atLimit })), "/");
    expect(await screen.findByRole("link", { name: "شراء المزيد" })).toBeInTheDocument();
  });
});

describe("CreditsIndicator", () => {
  beforeEach(() => sale());
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the credits left; the owner opens credit packs, and the tooltip says how they split", async () => {
    await renderWithRouter(<CreditsIndicator account={meAccount()} />, "/");
    const link = await screen.findByRole("link", { name: "AI credits: 820" });
    expect(link).toHaveAttribute("href", "/accounts/a1/billing?buy=aiCredits");
    fireEvent.focus(link);
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveTextContent("320 this month, 500 from packs");
    expect(tip).toHaveTextContent("Select to buy more");
    expect(tip).toHaveTextContent("Each action uses credits for what it costs");
  });

  it("opens billing without buying while credit packs are not on sale", async () => {
    sale(["users"]);
    await renderWithRouter(<CreditsIndicator account={meAccount()} />, "/");
    const link = await screen.findByRole("link", { name: "AI credits: 820" });
    await waitFor(() => expect(link).toHaveAttribute("href", "/accounts/a1/billing"));
    fireEvent.focus(link);
    expect(await screen.findByRole("tooltip")).not.toHaveTextContent("Select to buy more");
  });

  it("opens billing without buying for others", async () => {
    await renderWithRouter(<CreditsIndicator account={meAccount({ role: "admin" })} />, "/");
    expect(await screen.findByRole("link", { name: "AI credits: 820" })).toHaveAttribute(
      "href",
      "/accounts/a1/billing",
    );
  });

  it("says unlimited, and works in Arabic", async () => {
    const unlimited = meUsage({
      credits: {
        unlimited: true,
        allowance: null,
        monthly: 0,
        packs: 0,
        nextResetAt: null,
      },
    });
    const { unmount } = await renderWithRouter(
      <CreditsIndicator account={meAccount({ usage: unlimited })} />,
      "/",
    );
    expect(await screen.findByRole("link", { name: "AI credits: unlimited" })).toBeInTheDocument();
    unmount();
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<CreditsIndicator account={meAccount()} />, "/");
    expect(
      await screen.findByRole("link", { name: "أرصدة الذكاء الاصطناعي: 820" }),
    ).toBeInTheDocument();
  });
});
