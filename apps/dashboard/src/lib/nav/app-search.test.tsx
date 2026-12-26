import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount } from "@/test/me-fixtures";
import { renderWithRouter } from "@/test/render";
import type { Me } from "../session";
import { AppSearch } from "./app-search";
import type { NavContext } from "./workspace-pages";

const me = {
  user: { id: "u1", email: "test-owner-1@example.test", name: "Test Owner", locale: "en" },
  accounts: [],
  workspaces: [
    { id: "w1", name: "Test Business 1", accountId: "a1" },
    { id: "w2", name: "Test Business 2", accountId: "a1" },
  ],
  pendingInvites: [],
} as unknown as Me;
const allOn: NavContext["flags"] = { team: true, publishing: true, brief: true, brand: true, sites: true, messages: true, storePayments: true };

async function open(role: "owner" | "admin" | "member", flags = allOn) {
  const onSignOut = vi.fn();
  await renderWithRouter(<AppSearch me={me} workspaceId="w1" account={meAccount({ role })} nav={{ role, flags }} onSignOut={onSignOut} />, "/w/w1");
  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  const dialog = screen.getByRole("dialog");
  // Each entry's label, without the page it is in.
  const names = () => within(dialog).queryAllByRole("option").map((option) => option.querySelector("[dir=auto]")?.textContent ?? "");
  const type = (text: string) => fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: text } });
  return { dialog, names, type, onSignOut };
}

/** The command search (decided 2026-12-21): what the menus offer, by the same rules. */
describe("AppSearch", () => {
  afterEach(() => window.localStorage.clear());

  it("offers a member the workspace's pages and the places inside them, never what is the owner's and admins'", async () => {
    const { names, type } = await open("member");
    expect(names()).toEqual(expect.arrayContaining(["Team chat", "Dashboard", "Orders", "Site editor", "Waiting for you", "Overview", "Your profile"]));
    expect(names().join("|")).not.toMatch(/Revenue|Shoppers|Members|Billing|Plans/);
    type("revenue");
    expect(names()).toEqual([]);
  });

  it("offers the owner the account's pages, an admin all but the owner's", async () => {
    const owner = await open("owner");
    expect(owner.names()).toEqual(expect.arrayContaining(["Revenue", "Shoppers", "Members", "Workspaces", "Billing", "Plans", "Account settings"]));
    document.body.innerHTML = "";
    const admin = await open("admin");
    expect(admin.names()).toEqual(expect.arrayContaining(["Revenue", "Members", "Billing"]));
    expect(admin.names().join("|")).not.toMatch(/Plans|Account settings/);
  });

  it("hides a page whose flag is off, and finds a page by its Arabic name on an English page", async () => {
    const { names, type } = await open("owner", { ...allOn, sites: false });
    expect(names().join("|")).not.toMatch(/Orders|Products|Site editor/);
    type("الحملات");
    // The page, and the Analytics tab of the same name.
    expect(names()).toEqual(["Campaigns", "Campaigns"]);
  });

  it("lists the person's other workspaces, and signs out", async () => {
    const { names, type, dialog, onSignOut } = await open("member");
    expect(names()).toContain("Test Business 2");
    expect(names()).not.toContain("Test Business 1");
    type("sign out");
    fireEvent.click(within(dialog).getByRole("option", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("speaks Arabic, and finds by the English name too", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const { names, type } = await open("owner");
    type("orders");
    expect(names()).toContain("الطلبات");
  });
});
