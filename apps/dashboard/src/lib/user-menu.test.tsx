import { fireEvent, screen, waitFor } from "@testing-library/react";
import { useQuery } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { type Me, meQuery } from "./session";
import { UserMenu } from "./user-menu";

const me = {
  user: { id: "u1", email: "test-owner-1@example.test", name: "Test Owner", locale: "en" },
  accounts: [],
  workspaces: [],
  pendingInvites: [],
} as unknown as Me;

/** The menu as the shell renders it: reading the session from the query cache. */
function Shell({
  onSignOut = () => {},
  ownedAccountId = null as string | null,
  managedAccountId = null as string | null,
  onCustomizeMenu = undefined as (() => void) | undefined,
}) {
  const current = useQuery({ ...meQuery, initialData: me, staleTime: Infinity }).data ?? me;
  return (
    <UserMenu
      me={current}
      managedAccountId={managedAccountId}
      ownedAccountId={ownedAccountId}
      onSignOut={onSignOut}
      {...(onCustomizeMenu ? { onCustomizeMenu } : {})}
    />
  );
}

const open = () =>
  fireEvent.keyDown(screen.getByRole("button", { name: "Your menu" }), { key: "Enter" });

/** A reply the test releases when it chooses. */
function held() {
  let release!: (reply: { status: number; body?: unknown }) => void;
  const reply = new Promise<{ status: number; body?: unknown }>((resolve) => (release = resolve));
  return { reply, release };
}

describe("UserMenu", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("switches light and dark, named for what it switches to (the top bar has no switch of its own)", async () => {
    window.localStorage.setItem("orvistra.theme", "light");
    await renderWithRouter(<Shell />);
    open();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Switch to dark mode" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    open();
    expect(await screen.findByRole("menuitem", { name: "Switch to light mode" })).toBeInTheDocument();
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it("offers to customize the side menu only where there is one", async () => {
    const onCustomizeMenu = vi.fn();
    const first = await renderWithRouter(<Shell />);
    open();
    expect(await screen.findByRole("menuitem", { name: "Your profile" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Customize the menu" })).not.toBeInTheDocument();
    first.unmount();
    await renderWithRouter(<Shell onCustomizeMenu={onCustomizeMenu} />);
    open();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Customize the menu" }));
    expect(onCustomizeMenu).toHaveBeenCalledTimes(1);
  });

  it("shows who is signed in, their profile, managing the account they own, and signs out", async () => {
    const onSignOut = vi.fn();
    await renderWithRouter(
      <Shell onSignOut={onSignOut} ownedAccountId="a-own" managedAccountId="a-own" />,
    );
    expect(screen.getByRole("button", { name: "Your menu" })).toHaveTextContent("Test Owner");

    open();
    expect(await screen.findByRole("menuitem", { name: "Your profile" })).toHaveAttribute(
      "href",
      "/settings/profile",
    );
    expect(screen.getByRole("menuitem", { name: "Members" })).toHaveAttribute(
      "href",
      "/accounts/a-own/members",
    );
    expect(screen.getByRole("menuitem", { name: "Workspaces" })).toHaveAttribute(
      "href",
      "/accounts/a-own/workspaces",
    );
    expect(screen.getByRole("menuitem", { name: "Account settings" })).toHaveAttribute(
      "href",
      "/accounts/a-own/settings",
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it("offers an admin the account's members and workspaces, not its settings", async () => {
    await renderWithRouter(<Shell managedAccountId="a-shared" />);
    open();
    expect(await screen.findByRole("menuitem", { name: "Members" })).toHaveAttribute(
      "href",
      "/accounts/a-shared/members",
    );
    expect(screen.queryByRole("menuitem", { name: "Account settings" })).not.toBeInTheDocument();
  });

  it("offers a member nothing to manage", async () => {
    await renderWithRouter(<Shell />);
    open();
    await screen.findByRole("menuitem", { name: "Your profile" });
    expect(screen.queryByRole("menuitem", { name: "Members" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Account settings" })).not.toBeInTheDocument();
  });

  it("changes the language at once, saves it on the profile, and goes back if the API refuses", async () => {
    const first = held();
    const requests = mockApi({ "PATCH /v1/me": () => first.reply });
    await renderWithRouter(<Shell />);
    queryClient.setQueryData(meQuery.queryKey, me);

    open();
    fireEvent.keyDown(await screen.findByRole("menuitem", { name: "Language" }), {
      key: "ArrowRight",
    });
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "العربية" }));
    // Shown while the API has not answered (the reply is held).
    await waitFor(() =>
      expect(queryClient.getQueryData<Me>(meQuery.queryKey)?.user.locale).toBe("ar"),
    );
    await waitFor(() => expect(requests.some((r) => r.method === "PATCH")).toBe(true));
    expect(await requests.find((r) => r.method === "PATCH")!.json()).toEqual({ locale: "ar" });

    first.release(apiError(503, "service_unavailable"));
    await waitFor(() =>
      expect(queryClient.getQueryData<Me>(meQuery.queryKey)?.user.locale).toBe("en"),
    );
  });

  it("keeps the new language once saved", async () => {
    mockApi({
      "PATCH /v1/me": () => ok({ ...me.user, locale: "ar" }),
      "GET /v1/auth/me": () => ok({ ...me, user: { ...me.user, locale: "ar" } }),
    });
    await renderWithRouter(<Shell />);
    queryClient.setQueryData(meQuery.queryKey, me);
    open();
    fireEvent.keyDown(await screen.findByRole("menuitem", { name: "Language" }), {
      key: "ArrowRight",
    });
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "العربية" }));
    await waitFor(() =>
      expect(queryClient.getQueryData<Me>(meQuery.queryKey)?.user.locale).toBe("ar"),
    );
  });
});
