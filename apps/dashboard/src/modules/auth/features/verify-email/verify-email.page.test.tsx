import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { VerifyEmailPage } from "./verify-email.page";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));

describe("VerifyEmailPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("sends the token from the fragment once, and hands on the new workspace and the plan chosen first", async () => {
    window.history.replaceState(null, "", "/verify-email#token=tok-ok-1");
    const requests = mockApi({
      "POST /v1/auth/email-verification": () =>
        ok({
          workspaceId: "ws-1",
          accountId: "acc-1",
          plan: { packageKey: "starter", period: "month_3" },
        }),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    const onVerified = vi.fn();
    renderWithApp(<VerifyEmailPage onVerified={onVerified} />);

    await waitFor(() =>
      expect(onVerified).toHaveBeenCalledWith({
        workspaceId: "ws-1",
        accountId: "acc-1",
        plan: { packageKey: "starter", period: "month_3" },
      }),
    );
    const calls = requests.filter((r) => r.url.endsWith("/v1/auth/email-verification"));
    expect(calls).toHaveLength(1);
    expect(await calls[0]!.json()).toEqual({ token: "tok-ok-1" });
    expect(window.location.hash).toBe("");
  });

  it("offers a new link when the link was used or expired", async () => {
    window.history.replaceState(null, "", "/verify-email#token=tok-used-1");
    mockApi({ "POST /v1/auth/email-verification": () => apiError(400, "token_invalid") });
    renderWithApp(<VerifyEmailPage onVerified={vi.fn()} />);
    expect(
      await screen.findByText(
        "It has expired or was already used. Enter your email and we'll send a new one.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    window.history.replaceState(null, "", "/verify-email#token=tok-used-2");
    mockApi({ "POST /v1/auth/email-verification": () => apiError(400, "token_invalid") });
    renderWithApp(<VerifyEmailPage onVerified={vi.fn()} />);
    expect(
      await screen.findByRole("heading", { name: "هذا الرابط لم يعد يعمل" }),
    ).toBeInTheDocument();
  });
});
