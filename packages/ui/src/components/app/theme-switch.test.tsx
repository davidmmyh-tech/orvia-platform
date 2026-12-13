import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithI18n } from "../../test/render";
import { THEME_STORAGE_KEY, ThemeSwitch } from "./theme-switch";

describe("ThemeSwitch", () => {
  afterEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it("switches to dark and back, and remembers the choice", () => {
    renderWithI18n(<ThemeSwitch />);
    fireEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("starts from the saved theme", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    renderWithI18n(<ThemeSwitch />);
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeInTheDocument();
  });
});
