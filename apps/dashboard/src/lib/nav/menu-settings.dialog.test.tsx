import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderWithRouter } from "@/test/render";
import { MenuSettingsDialog } from "./menu-settings.dialog";
import { useHiddenGroups } from "./use-hidden-groups";
import { navGroupsFor, type NavContext } from "./workspace-pages";

const everything: NavContext = { role: "owner", flags: { team: true, publishing: true, brief: true, brand: true, sites: true, messages: true, storePayments: false } };

/** The dialog with the menu it decides for, as the shell holds them. */
function Menu({ workspaceId = "w1", ctx = everything }: { workspaceId?: string; ctx?: NavContext }) {
  const hiding = useHiddenGroups(workspaceId);
  const [open, setOpen] = useState(true);
  const { groups } = navGroupsFor(ctx);
  return (
    <>
      <ul aria-label="menu">
        {groups.filter((group) => !hiding.isHidden(group.id)).map((group) => (
          <li key={group.id}>{group.id}</li>
        ))}
      </ul>
      <MenuSettingsDialog open={open} onOpenChange={setOpen} groups={groups} isHidden={hiding.isHidden} setHidden={hiding.setHidden} />
    </>
  );
}
// Read from the page itself: an open dialog hides everything behind it from the roles.
const shown = () => [...document.querySelectorAll('[aria-label="menu"] li')].map((item) => item.textContent);

describe("MenuSettingsDialog", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => window.localStorage.clear());

  it("shows every group until the person turns one off, and turns it back on", async () => {
    await renderWithRouter(<Menu />);
    const dialog = await screen.findByRole("dialog", { name: "Show only what you use" });
    expect(dialog).toHaveTextContent("Nothing is switched off or deleted");
    // Each group says which pages it holds, and all start on, whatever the plan.
    expect(screen.getByText("Your website, Products, Discounts")).toBeInTheDocument();
    expect(screen.getAllByRole("switch").every((each) => each.getAttribute("aria-checked") === "true")).toBe(true);
    expect(shown()).toEqual(["setup", "work", "social", "store", "selling", "soon"]);

    fireEvent.click(screen.getByRole("switch", { name: /^Store/ }));
    fireEvent.click(screen.getByRole("switch", { name: /^Selling/ }));
    expect(shown()).toEqual(["setup", "work", "social", "soon"]);
    expect(JSON.parse(window.localStorage.getItem("orvistra.nav.hidden")!)).toEqual({ w1: ["store", "selling"] });

    fireEvent.click(screen.getByRole("switch", { name: /^Store/ }));
    expect(shown()).toEqual(["setup", "work", "social", "store", "soon"]);
  });

  it("offers only the groups the person has", async () => {
    await renderWithRouter(<Menu ctx={{ ...everything, flags: { ...everything.flags, sites: false } }} />);
    await screen.findByRole("dialog", { name: "Show only what you use" });
    expect(screen.queryByRole("switch", { name: /^Store/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("switch")).toHaveLength(4);
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<Menu />);
    expect(await screen.findByRole("dialog", { name: "اعرض اللي بتستخدمه بس" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /^المتجر/ })).toBeInTheDocument();
  });
});
