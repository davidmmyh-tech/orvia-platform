import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { I18nProvider } from "@orvia/i18n/react";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { messages } from "@/lib/i18n";
import { InboxPage } from "./inbox.page";

function renderInbox() {
  return render(
    <I18nProvider messages={messages}>
      <InboxPage />
    </I18nProvider>,
  );
}

describe("InboxPage", () => {
  afterEach(() => window.localStorage.clear());

  it("shows the empty inbox in English", () => {
    renderInbox();
    expect(screen.getByRole("heading", { level: 1, name: "Approval inbox" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
  });

  it("shows the empty inbox in Arabic, right to left", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    renderInbox();
    expect(screen.getByRole("heading", { level: 1, name: "صندوق الموافقات" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(document.documentElement).toHaveAttribute("lang", "ar");
  });
});
