import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/session";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { ProfilePage } from "./profile.page";

const me: Me = {
  user: { id: "u1", email: "owner@example.test", name: "Test Owner", locale: "en", emailSuppressed: false, recoveryRequestWaiting: false },
  accounts: [{ id: "a1", role: "owner", billingCountry: "EG", currency: "EGP", deletionScheduledFor: null, workspaceNames: [], suspension: null, region: "egypt", subscription: null, plan: "subscription" as const, trialEndsAt: null }],
  workspaces: [{ id: "w1", accountId: "a1", name: "Test Business 1" }],
};

describe("ProfilePage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("saves the name and language, and switches the language at once", async () => {
    const requests = mockApi({ "PATCH /v1/me": () => ok({ ...me.user, name: "Test Owner 2", locale: "ar" }) });
    renderWithApp(<ProfilePage me={me} changeEmail={null} changePassword={null} signOutEverywhere={null} />);
    expect(screen.getByText("owner@example.test")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Test Owner 2" } });
    fireEvent.change(document.querySelector("select")!, { target: { value: "ar" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("heading", { name: "ملفك الشخصي" })).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement).toHaveAttribute("dir", "rtl"));
    expect(await requests.find((r) => r.method === "PATCH")!.json()).toEqual({ name: "Test Owner 2", locale: "ar" });
  });
});
