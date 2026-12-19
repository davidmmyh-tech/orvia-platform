import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithRouter } from "@/test/render";
import { LockedBanner } from "./locked-banner";

const workspace = (locked: boolean) => ({ id: "w2", accountId: "a1", name: "Second shop", locked });

describe("LockedBanner", () => {
  afterEach(() => window.localStorage.clear());

  it("shows nothing for a workspace in use", async () => {
    await renderWithRouter(<LockedBanner workspace={workspace(false)} role="owner" />, "/w/w2");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("tells the owner the workspace is locked and where to unlock it", async () => {
    await renderWithRouter(<LockedBanner workspace={workspace(true)} role="owner" />, "/w/w2");
    expect(
      screen.getByText(/Second shop is locked: it is beyond what your plan covers\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open billing" })).toHaveAttribute(
      "href",
      "/accounts/a1/billing",
    );
  });

  it("tells everyone else who can unlock it, in Arabic too", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<LockedBanner workspace={workspace(true)} role="member" />, "/w/w2");
    expect(screen.getByText(/مالك الحساب يستطيع فتحها\./)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
