import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { EnglishOnlyProvider } from "@orvistra/i18n/react";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useFormMessage } from "./form-field";
import { LanguageSwitch } from "./language-switch";
import { renderWithI18n } from "../../test/render";

function Message({ message }: { message: string }) {
  return <p>{useFormMessage({ message })}</p>;
}

describe("an English-only app (the admin)", () => {
  afterEach(() => window.localStorage.clear());

  it("stays English and left to right, even when Arabic was chosen elsewhere, with no language switch", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    render(
      <EnglishOnlyProvider>
        <LanguageSwitch />
        <Message message="validation.required" />
      </EnglishOnlyProvider>,
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Fill this in.")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
  });

  it("shows a form message written as English text as it is", () => {
    render(
      <EnglishOnlyProvider>
        <Message message="Pick a role." />
      </EnglishOnlyProvider>,
    );
    expect(screen.getByText("Pick a role.")).toBeInTheDocument();
  });

  it("keeps the generic message for unknown keys in a bilingual app", () => {
    renderWithI18n(
      <>
        <LanguageSwitch />
        <Message message="Pick a role." />
      </>,
    );
    expect(screen.getByRole("button", { name: "Language" })).toBeInTheDocument();
    expect(screen.queryByText("Pick a role.")).not.toBeInTheDocument();
  });
});
