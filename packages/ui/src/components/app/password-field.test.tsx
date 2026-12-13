import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PasswordField } from "./form-field";
import { renderWithI18n } from "../../test/render";

describe("PasswordField", () => {
  afterEach(() => window.localStorage.clear());

  it("opens hidden, and the eye button shows then hides the password", () => {
    renderWithI18n(<PasswordField id="password" label="Password" defaultValue="secret" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("names the button in Arabic", () => {
    renderWithI18n(<PasswordField id="password" label="كلمة المرور" />, "ar");
    expect(screen.getByRole("button", { name: "إظهار كلمة المرور" })).toBeInTheDocument();
  });

  it("never submits the form", () => {
    let submitted = false;
    renderWithI18n(
      <form onSubmit={(event) => { event.preventDefault(); submitted = true; }}>
        <PasswordField id="password" label="Password" />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(submitted).toBe(false);
  });
});
