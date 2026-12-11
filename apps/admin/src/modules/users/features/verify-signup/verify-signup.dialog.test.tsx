import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { PendingSignup } from "../../shared/users.service";
import { VerifySignupDialog } from "./verify-signup.dialog";

const signup: PendingSignup = {
  id: "p1",
  email: "owner-1@example.test",
  name: "Test Owner",
  businessName: "Test Business 1",
  billingCountry: "EG",
  locale: "en",
  createdAt: "2026-01-05T09:00:00.000Z",
  expiresAt: "2026-01-06T09:00:00.000Z",
};

describe("VerifySignupDialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("warns before verifying, then verifies and says so", async () => {
    const requests = mockApi({ "POST /v1/admin/pending-signups/p1/verify": () => ok({ userId: "u1", accountId: "a1", workspaceId: "w1" }, 201) });
    renderWithApp(<VerifySignupDialog signup={signup} />);
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(screen.getByText(/Only verify after confirming another way/)).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Verify sign-up" }));
    expect(await screen.findByText("Verified. owner-1@example.test can sign in now.")).toBeInTheDocument();
  });

  it("says when the sign-up is gone, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "POST /v1/admin/pending-signups/p1/verify": () => apiError(404, "not_found") });
    renderWithApp(<VerifySignupDialog signup={signup} />);
    fireEvent.click(screen.getByRole("button", { name: "تأكيد" }));
    fireEvent.click(screen.getByRole("button", { name: "تأكيد التسجيل" }));
    expect(await screen.findByText("لم نعثر على ما تبحث عنه.")).toBeInTheDocument();
  });
});
