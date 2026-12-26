import { fireEvent, screen, waitFor } from "@testing-library/react";
import { meAccount } from "@/test/me-fixtures";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/session";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { ProfilePage } from "./profile.page";

const me: Me = {
  user: {
    id: "u1",
    email: "owner@example.test",
    name: "Test Owner",
    phone: "+201012345678",
    locale: "en",
    emailSuppressed: false,
    recoveryRequestWaiting: false,
  },
  accounts: [meAccount()],
  workspaces: [{ id: "w1", accountId: "a1", name: "Test Business 1", locked: false }],
};

describe("ProfilePage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("saves the name and language, and switches the language at once", async () => {
    const requests = mockApi({
      "PATCH /v1/me": () => ok({ ...me.user, name: "Test Owner 2", phone: null, locale: "ar" }),
    });
    renderWithApp(
      <ProfilePage me={me} changeEmail={null} changePassword={null} signOutEverywhere={null} />,
    );
    expect(screen.getByText("owner@example.test")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Test Owner 2" } });
    // Emptied: the number is taken away.
    expect(screen.getByLabelText(/^Your mobile number/)).toHaveValue("+201012345678");
    fireEvent.change(screen.getByLabelText(/^Your mobile number/), { target: { value: "" } });
    fireEvent.change(document.querySelector("select")!, { target: { value: "ar" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("heading", { name: "ملفك الشخصي" })).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement).toHaveAttribute("dir", "rtl"));
    expect(await requests.find((r) => r.method === "PATCH")!.json()).toEqual({
      name: "Test Owner 2",
      phone: "",
      locale: "ar",
    });
  });
});
