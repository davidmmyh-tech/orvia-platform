import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, renderWithRouter } from "@/test/render";
import { AccountBanners, AccountSuspended, openWhileSuspended } from "./account-status";
import type { Me } from "./session";

const me: Me = {
  user: {
    id: "u1",
    email: "owner@example.test",
    name: "Test Owner",
    phone: null,
    locale: "en",
    emailSuppressed: false,
    recoveryRequestWaiting: false,
  },
  accounts: [],
  workspaces: [],
};
const suspension = {
  reason: "payment_issue" as const,
  message: "Contact support.",
  since: "2026-01-07T09:00:00.000Z",
};

describe("account status", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("keeps the user's settings, export and deletion open while suspended", () => {
    expect(openWhileSuspended("/settings/profile")).toBe(true);
    expect(openWhileSuspended("/accounts/a1/settings")).toBe(true);
    expect(openWhileSuspended("/accounts/a1/deletion")).toBe(true);
    expect(openWhileSuspended("/accounts/a1/members")).toBe(false);
    expect(openWhileSuspended("/w/w1")).toBe(false);
  });

  it("shows why the account is paused, staff's note as written, and the owner's way to settings", async () => {
    await renderWithRouter(<AccountSuspended suspension={suspension} accountId="a1" owner />);
    expect(screen.getByRole("heading", { name: "This account is paused" })).toBeInTheDocument();
    expect(screen.getByText("Why: There's a problem with a payment.")).toBeInTheDocument();
    expect(screen.getByText("Contact support.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Account settings" })).toHaveAttribute(
      "href",
      "/accounts/a1/settings",
    );
  });

  it("gives a member only their own accounts, in Arabic too", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(
      <AccountSuspended
        suspension={{ ...suspension, message: null }}
        accountId="a1"
        owner={false}
      />,
    );
    expect(screen.getByRole("heading", { name: "الحساب ده متوقف مؤقتًا" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "إعدادات الحساب" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "حساباتك" })).toBeInTheDocument();
  });

  it("warns when emails stopped, and nothing otherwise", async () => {
    const { unmount } = await renderWithRouter(<AccountBanners me={me} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    unmount();
    await renderWithRouter(
      <AccountBanners me={{ ...me, user: { ...me.user, emailSuppressed: true } }} />,
    );
    expect(
      screen.getByText(/Our emails to owner@example.test aren't arriving/),
    ).toBeInTheDocument();
  });

  it('cancels a recovery request with "This wasn\'t me"', async () => {
    const requests = mockApi({
      "DELETE /v1/me/account-recovery": () => ({ status: 204 }),
      "GET /v1/auth/me": () => ({ status: 200, body: { data: me } }),
    });
    await renderWithRouter(
      <AccountBanners me={{ ...me, user: { ...me.user, recoveryRequestWaiting: true } }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "This wasn't me" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Done. We canceled the request.");
    expect(requests.some((r) => r.method === "DELETE")).toBe(true);
  });
});
