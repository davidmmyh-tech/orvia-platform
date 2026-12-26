import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithApp } from "@/test/render";
import { SocialMessagesPage } from "./social-messages.page";

describe("SocialMessagesPage", () => {
  afterEach(() => window.localStorage.clear());

  it("says it is coming, that nothing is read or sent today, and offers nothing to do but see the channels", () => {
    renderWithApp(<SocialMessagesPage channelsLink={(label) => <a href="/channels">{label}</a>} />);
    expect(screen.getByRole("heading", { name: "Social messages" })).toBeInTheDocument();
    const apps = within(screen.getByRole("list", { name: "Apps coming" })).getAllByRole("listitem");
    expect(apps.map((app) => app.textContent)).toEqual(["FacebookSoon", "InstagramSoon", "WhatsAppSoon"]);
    expect(apps.every((app) => app.querySelector("img[src]"))).toBe(true);
    expect(screen.getByText("One inbox for your channels")).toBeInTheDocument();
    expect(screen.getByText(/No social messages are read or sent from here yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See your channels" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("works in Arabic, and without the channels page", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    renderWithApp(<SocialMessagesPage />);
    expect(screen.getByRole("heading", { name: "رسايل السوشيال ميديا" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
