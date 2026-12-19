import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { mockApi, renderWithApp } from "@/test/render";
import { SignInPage } from "./sign-in.page";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));

const refuse =
  (status: number, errorCode: string, details: { field: string; rule: string }[] = []) =>
  () => ({
    status,
    body: {
      statusCode: status,
      errorCode,
      message: errorCode,
      requestId: "test-request-1",
      details,
    },
  });

function submit(
  email = "owner@example.test",
  password = "test-password-123",
  labels = { email: "Email", password: "Password", submit: "Sign in" },
) {
  fireEvent.change(screen.getByLabelText(labels.email), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(labels.password), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: labels.submit }));
}

describe("SignInPage (dashboard)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("leads from the logo to the website, in the page's language", () => {
    mockApi({});
    renderWithApp(<SignInPage onSignedIn={() => {}} />);
    for (const link of screen.getAllByRole("link", { name: "Go to the Orvistra website" })) {
      expect(link).toHaveAttribute("href", "http://localhost:3000/");
    }
  });

  it("leads to the Arabic website in Arabic", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({});
    renderWithApp(<SignInPage onSignedIn={() => {}} />);
    expect(screen.getAllByRole("link", { name: "الذهاب إلى موقع أورفيسترا" })[0]).toHaveAttribute("href", "http://localhost:3000/ar");
  });

  it("signs in and moves on", async () => {
    mockApi({ "POST /v1/auth/login": () => ({ status: 204 }) });
    const onSignedIn = vi.fn();
    renderWithApp(<SignInPage onSignedIn={onSignedIn} />);
    submit();
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
  });

  it("forgets the cached signed-out answer, so the next page asks the API again", async () => {
    mockApi({ "POST /v1/auth/login": () => ({ status: 204 }) });
    const onSignedIn = vi.fn(() =>
      expect(queryClient.getQueryData(meQuery.queryKey)).toBeUndefined(),
    );
    renderWithApp(<SignInPage onSignedIn={onSignedIn} />);
    queryClient.setQueryData(meQuery.queryKey, null);
    submit();
    await waitFor(() => expect(onSignedIn).toHaveReturned());
  });

  it("says the email and password don't match, and clears the password", async () => {
    mockApi({ "POST /v1/auth/login": refuse(401, "invalid_credentials") });
    renderWithApp(<SignInPage onSignedIn={vi.fn()} />);
    submit();
    expect(
      await screen.findByText("That email and password don't match. Check them and try again."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByLabelText("Email")).toHaveValue("owner@example.test");
  });

  it("shows how long to wait after too many tries", async () => {
    mockApi({
      "POST /v1/auth/login": refuse(429, "sign_in_delayed", [{ field: "retryAfter", rule: "8" }]),
    });
    renderWithApp(<SignInPage onSignedIn={vi.fn()} />);
    submit();
    expect(
      await screen.findByText("Too many tries. Wait 8 seconds, then try again."),
    ).toBeInTheDocument();
  });

  it("offers to send the link again when the email is not confirmed yet", async () => {
    const requests = mockApi({
      "POST /v1/auth/login": refuse(403, "email_not_verified"),
      "POST /v1/auth/email-verification/resend": () => ({ status: 204 }),
    });
    renderWithApp(<SignInPage onSignedIn={vi.fn()} />);
    submit();
    fireEvent.click(await screen.findByRole("button", { name: "Send the link again" }));
    expect(
      await screen.findByText("If a sign-up is waiting for this email, a new link is on its way."),
    ).toBeInTheDocument();
    expect(await requests.find((r) => r.url.endsWith("/resend"))!.json()).toEqual({
      email: "owner@example.test",
    });
  });

  it("says a reset worked", () => {
    renderWithApp(<SignInPage onSignedIn={vi.fn()} notice="password-changed" />);
    expect(
      screen.getByText("Your password was changed. Sign in with the new one."),
    ).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({
      "POST /v1/auth/login": refuse(429, "sign_in_delayed", [{ field: "retryAfter", rule: "2" }]),
    });
    renderWithApp(<SignInPage onSignedIn={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "تسجيل الدخول إلى أورفيسترا" })).toBeInTheDocument();
    submit("owner@example.test", "test-password-123", {
      email: "البريد الإلكتروني",
      password: "كلمة المرور",
      submit: "تسجيل الدخول",
    });
    expect(
      await screen.findByText("محاولات كثيرة. انتظر 2 ثانية ثم حاول مرة أخرى."),
    ).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
