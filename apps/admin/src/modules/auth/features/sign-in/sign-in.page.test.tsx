import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, renderWithApp } from "@/test/render";
import { SignInPage } from "./sign-in.page";

function fillAndSubmit(
  username: string,
  password: string,
  labels = { username: "Username", password: "Password", submit: "Sign in" },
) {
  fireEvent.change(screen.getByLabelText(labels.username), { target: { value: username } });
  fireEvent.change(screen.getByLabelText(labels.password), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: labels.submit }));
}

describe("SignInPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("signs in and moves on", async () => {
    const requests = mockApi({ "POST /v1/admin/auth/staff/login": () => ({ status: 204 }) });
    const onSignedIn = vi.fn();
    renderWithApp(<SignInPage onSignedIn={onSignedIn} />);

    fillAndSubmit("test-editor-1", "test-password-123");

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
    const login = requests.find((r) => r.url.endsWith("/v1/admin/auth/staff/login"))!;
    expect(await login.json()).toEqual({
      username: "test-editor-1",
      password: "test-password-123",
    });
  });

  it("says when the username and password don't match, and clears the password", async () => {
    mockApi({ "POST /v1/admin/auth/staff/login": () => apiError(401, "invalid_credentials") });
    const onSignedIn = vi.fn();
    renderWithApp(<SignInPage onSignedIn={onSignedIn} />);

    fillAndSubmit("test-editor-1", "wrong-password-1");

    expect(
      await screen.findByText("That username and password don't match. Check them and try again."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("works in Arabic, including the rate-limit message", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "POST /v1/admin/auth/staff/login": () => apiError(429, "rate_limited") });
    renderWithApp(<SignInPage onSignedIn={vi.fn()} />);

    expect(
      screen.getByRole("heading", { name: "تسجيل الدخول إلى إدارة أورفيا" }),
    ).toBeInTheDocument();
    fillAndSubmit("test-editor-1", "test-password-123", {
      username: "اسم المستخدم",
      password: "كلمة المرور",
      submit: "تسجيل الدخول",
    });

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });

  it("sends nothing when a field is empty, and says which", async () => {
    const requests = mockApi({});
    renderWithApp(<SignInPage onSignedIn={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findAllByText("Fill this in.")).toHaveLength(2);
    expect(requests).toHaveLength(0);
  });

  it("offers no self-service reset", () => {
    renderWithApp(<SignInPage onSignedIn={vi.fn()} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(
      screen.getByText("Forgot your password? Ask an admin to set a new one."),
    ).toBeInTheDocument();
  });
});
