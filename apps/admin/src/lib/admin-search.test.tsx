import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithApp } from "@/test/render";
import { AdminSearch } from "./admin-search";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<typeof import("@tanstack/react-router")>()), useRouter: () => ({ navigate }) }));

function open(role: "admin" | "editor" | "support") {
  renderWithApp(<AdminSearch role={role} staffId="s1" onSignOut={() => undefined} />);
  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  const dialog = screen.getByRole("dialog", { name: "Search the app" });
  const names = () => within(dialog).queryAllByRole("option").map((option) => option.querySelector("[dir=auto]")?.textContent ?? "");
  return { dialog, names };
}

/** The admin's command search (decided 2026-12-21): what the side menu offers, by the same role rule. */
describe("AdminSearch", () => {
  afterEach(() => {
    navigate.mockReset();
    window.localStorage.clear();
  });

  it("offers an editor only what an editor can open", () => {
    const { names } = open("editor");
    expect(names()).toEqual(["Content", "Recovery", "Switch light and dark", "Sign out"]);
  });

  it("offers support staff the support pages alone (support-chat.md)", () => {
    const { names } = open("support");
    expect(names()).toEqual(["Support", "Support hours", "Switch light and dark", "Sign out"]);
  });

  it("offers an admin every page and the pages under them, and goes there with the page's filters cleared", () => {
    const { dialog, names } = open("admin");
    expect(names()).toEqual(expect.arrayContaining(["Support", "Support hours", "Monitoring", "Logs", "Outbox", "Accounts", "Add-ons", "Free account", "Feature flags", "Data retention"]));
    fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "customers" } });
    fireEvent.click(within(dialog).getByRole("option", { name: "Accounts" }));
    expect(navigate).toHaveBeenCalledWith({ to: "/accounts", search: { q: undefined } });
  });
});
