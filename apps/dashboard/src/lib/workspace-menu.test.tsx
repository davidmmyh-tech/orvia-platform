import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount, meLines, meUsage } from "@/test/me-fixtures";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import type { Me } from "./session";
import { addTarget, WorkspaceMenu } from "./workspace-menu";

const account = (id: string, role: "owner" | "admin" | "member", usage = meUsage()) =>
  meAccount({ id, role, usage });

const me = (
  accounts: ReturnType<typeof account>[],
  workspaces: { id: string; accountId: string; name: string }[],
) =>
  ({
    user: {
      id: "u1",
      email: "test-owner-1@example.test",
      name: "Test Owner",
      locale: "en",
      emailSuppressed: false,
      recoveryRequestWaiting: false,
    },
    accounts,
    workspaces,
    pendingInvites: [],
  }) as unknown as Me;

const both = me(
  [account("a-own", "owner"), account("a-shared", "member")],
  [
    { id: "w1", accountId: "a-own", name: "Test Business" },
    { id: "w2", accountId: "a-own", name: "Second Brand" },
    { id: "w3", accountId: "a-shared", name: "Shared Studio" },
  ],
);

/** Radix opens menus on a pointer press or Enter; jsdom has no pointer, so use the key. */
const open = (name: string) =>
  fireEvent.keyDown(screen.getByRole("button", { name }), { key: "Enter" });

describe("addTarget", () => {
  it("adds to the current account when the user manages it, else to the one they own", () => {
    expect(addTarget(both, "a-own")).toBe("a-own");
    expect(addTarget(both, "a-shared")).toBe("a-own");
    expect(addTarget(me([account("a-x", "admin")], []), "a-x")).toBe("a-x");
    expect(addTarget(me([account("a-x", "member")], []), "a-x")).toBeNull();
  });
});

describe("WorkspaceMenu", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("marks a locked workspace", async () => {
    const locked = me(
      [account("a-own", "owner")],
      [{ id: "w1", accountId: "a-own", name: "Test Business", locked: true } as never],
    );
    await renderWithRouter(<WorkspaceMenu me={locked} currentId="w1" />, "/w/w1");
    open("Switch workspace");
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByLabelText("Locked")).toBeInTheDocument();
  });

  it("shows the current workspace, lists every workspace by account, and offers to add one", async () => {
    const { router } = await renderWithRouter(<WorkspaceMenu me={both} currentId="w1" />, "/w/w1");
    expect(screen.getByRole("button", { name: "Switch workspace" })).toHaveTextContent(
      "Test Business",
    );

    open("Switch workspace");
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Your account")).toBeInTheDocument();
    expect(within(menu).getByText("Shared with you")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /Test Business/ })).toHaveAttribute(
      "aria-current",
      "page",
    );

    fireEvent.click(within(menu).getByRole("menuitem", { name: /Shared Studio/ }));
    await screen.findByText("page: /w/w3");

    await router.navigate({ to: "/w/$workspaceId", params: { workspaceId: "w1" } });
    open("Switch workspace");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Add workspace" }));
    expect(
      await screen.findByText("page: /accounts/a-own/workspaces?add=true"),
    ).toBeInTheDocument();
  });

  it("at the plan's workspace limit, the owner buys a slot when one is on sale; nobody else is offered an add", async () => {
    const full = meUsage({
      features: [
        {
          feature: "users",
          limit: { unlimited: false, max: 3 },
          used: 1,
          overridden: false,
          addOns: 0,
          gifts: 0,
        },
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
    const workspaces = [{ id: "w1", accountId: "a-own", name: "Test Business" }];
    mockApi({ "GET /v1/accounts/a-own/lines": () => ok(meLines()) });
    const { unmount } = await renderWithRouter(
      <WorkspaceMenu me={me([account("a-own", "owner", full)], workspaces)} currentId="w1" />,
      "/w/w1",
    );
    open("Switch workspace");
    await screen.findByRole("menu");
    expect(screen.queryByRole("menuitem", { name: "Add workspace" })).not.toBeInTheDocument();
    expect(await screen.findByRole("menuitem", { name: "Buy more workspaces" })).toHaveAttribute(
      "href",
      "/accounts/a-own/billing?buy=workspaces",
    );
    unmount();

    // Not on sale: no way to buy is offered.
    mockApi({ "GET /v1/accounts/a-own/lines": () => ok(meLines(false)) });
    const notSold = await renderWithRouter(
      <WorkspaceMenu me={me([account("a-own", "owner", full)], workspaces)} currentId="w1" />,
      "/w/w1",
    );
    open("Switch workspace");
    await screen.findByRole("menu");
    await vi.waitFor(() =>
      expect(
        screen.queryByRole("menuitem", { name: "Buy more workspaces" }),
      ).not.toBeInTheDocument(),
    );
    notSold.unmount();

    await renderWithRouter(
      <WorkspaceMenu me={me([account("a-own", "admin", full)], workspaces)} currentId="w1" />,
      "/w/w1",
    );
    open("Switch workspace");
    await screen.findByRole("menu");
    expect(screen.queryByRole("menuitem", { name: /workspace/i })).not.toBeInTheDocument();
  });

  it("offers no add to someone who only has member access", async () => {
    const member = me(
      [account("a-shared", "member")],
      [{ id: "w3", accountId: "a-shared", name: "Shared Studio" }],
    );
    await renderWithRouter(<WorkspaceMenu me={member} currentId="w3" />, "/w/w3");
    open("Switch workspace");
    await screen.findByRole("menu");
    expect(screen.queryByRole("menuitem", { name: "Add workspace" })).not.toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<WorkspaceMenu me={both} currentId="w1" />, "/w/w1");
    open("تبديل مساحة العمل");
    expect(await screen.findByRole("menuitem", { name: "إضافة مساحة عمل" })).toBeInTheDocument();
    expect(screen.getByText("حسابك")).toBeInTheDocument();
  });
});
