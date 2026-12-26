import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { NavContext } from "@/lib/nav/workspace-pages";
import { renderWithRouter } from "@/test/render";
import { ComingSoon } from "./coming-soon";

const nav = (flags: Partial<NavContext["flags"]> = {}): NavContext => ({ role: "owner", flags: { team: true, publishing: true, brief: true, brand: true, sites: true, messages: true, storePayments: false, ...flags } });

afterEach(() => window.localStorage.clear());

/** workspace-home.md */
describe("ComingSoon", () => {
  it("lists every page marked Soon, each saying what is coming and leading to its page", async () => {
    await renderWithRouter(<ComingSoon workspaceId="w1" nav={nav()} />);
    const section = await screen.findByRole("region", { name: "Coming soon to Orvistra" });
    const links = within(section).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/w/w1/social-messages", "/w/w1/online-payment", "/w/w1/couriers", "/w/w1/marketplaces"]);
    expect(within(section).getAllByText("Soon")).toHaveLength(4);
    const couriers = within(section).getByRole("link", { name: /Couriers/ });
    expect(couriers).toHaveAttribute("href", "/w/w1/couriers");
    expect(couriers).toHaveTextContent("Soon you can hand an order to a courier from here");
  });

  it("drops online payment once staff open it, and shows nothing with neither the store nor the team", async () => {
    const { unmount } = await renderWithRouter(<ComingSoon workspaceId="w1" nav={nav({ storePayments: true })} />);
    expect(await screen.findAllByRole("link")).toHaveLength(3);
    unmount();
    await renderWithRouter(<ComingSoon workspaceId="w1" nav={nav({ sites: false, team: false })} />);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("speaks Egyptian Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<ComingSoon workspaceId="w1" nav={nav()} />);
    expect(await screen.findByRole("region", { name: "جاي قريب في أورفيسترا" })).toBeInTheDocument();
  });
});
