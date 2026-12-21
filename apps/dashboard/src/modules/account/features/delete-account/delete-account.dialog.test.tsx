import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { DeleteAccountDialog } from "./delete-account.dialog";

const preview = {
  id: "a1",
  workspaces: ["Test Business 1", "Test Business 2"],
  dueAt: "2026-12-26T12:00:00.000Z",
  scheduledFor: null,
  memberCount: 2,
  userGoes: false,
  staysIn: [{ id: "a2", workspaces: ["Test Business 9"] }],
};

describe("DeleteAccountDialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("says everything that goes before the password, and that the user stays while they work in another account", async () => {
    mockApi({
      "GET /v1/accounts/a1/deletion": () => ok(preview),
      "POST /v1/auth/password-confirmation": () => apiError(401, "invalid_credentials"),
    });
    renderWithApp(<DeleteAccountDialog accountId="a1" onScheduled={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

    expect(
      await screen.findByText("Deleted with all their work: Test Business 1 and Test Business 2."),
    ).toBeInTheDocument();
    expect(screen.getByText("Other people who lose access: 2.")).toBeInTheDocument();
    expect(screen.getByText(/It is deleted on December 26, 2026/)).toBeInTheDocument();
    expect(
      screen.getByText("Your Orvistra user stays, because you also work in:"),
    ).toBeInTheDocument();
    expect(screen.getByText("Test Business 9")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Your password"), {
      target: { value: "wrong-password-1" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Delete account" }).at(-1)!);
    expect(await screen.findByText("That password isn't right.")).toBeInTheDocument();
  });

  it("schedules the deletion, in Arabic, and says the user goes with it", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const requests = mockApi({
      "GET /v1/accounts/a1/deletion": () => ok({ ...preview, userGoes: true, staysIn: [] }),
      "POST /v1/auth/password-confirmation": () => ({ status: 204 }),
      "POST /v1/accounts/a1/deletion": () => ok({ dueAt: preview.dueAt }, 201),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    const onScheduled = vi.fn();
    renderWithApp(<DeleteAccountDialog accountId="a1" onScheduled={onScheduled} />);
    fireEvent.click(screen.getByRole("button", { name: "احذف الحساب" }));
    expect(await screen.findByText("المستخدم بتاعك ودخولك على أورفيسترا هيتحذفوا معاه.")).toBeInTheDocument();
    expect(screen.queryByText("Test Business 9")).toBeNull();

    fireEvent.change(screen.getByLabelText("كلمة المرور"), {
      target: { value: "test-password-123" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "احذف الحساب" }).at(-1)!);
    await waitFor(() => expect(onScheduled).toHaveBeenCalled());
    expect(requests.filter((r) => r.method === "POST").map((r) => new URL(r.url).pathname)).toEqual(
      ["/v1/auth/password-confirmation", "/v1/accounts/a1/deletion"],
    );
  });
});
