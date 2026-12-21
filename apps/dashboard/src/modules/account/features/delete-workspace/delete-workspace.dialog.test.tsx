import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { DeleteWorkspaceDialog } from "./delete-workspace.dialog";

const workspace = { id: "w2", accountId: "a1", name: "Test Business 2", locked: false };

describe("DeleteWorkspaceDialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a wrong password under its field, and deletes nothing", async () => {
    const requests = mockApi({
      "POST /v1/auth/password-confirmation": () => apiError(401, "invalid_credentials"),
    });
    renderWithApp(<DeleteWorkspaceDialog workspace={workspace} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Test Business 2" }));
    fireEvent.change(screen.getByLabelText("Your password"), {
      target: { value: "wrong-password-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete workspace" }));

    expect(await screen.findByText("That password isn't right.")).toBeInTheDocument();
    expect(screen.getByLabelText("Your password")).toHaveAttribute("aria-invalid", "true");
    expect(requests.some((r) => r.method === "DELETE")).toBe(false);
  });

  it("confirms the password, deletes, and closes, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const requests = mockApi({
      "POST /v1/auth/password-confirmation": () => ({ status: 204 }),
      "DELETE /v1/workspaces/w2": () => ({ status: 204 }),
      "GET /v1/auth/me": () =>
        ok({
          user: { id: "u1", email: "owner@example.test", name: "Test Owner", locale: "ar" },
          accounts: [],
          workspaces: [],
        }),
    });
    renderWithApp(<DeleteWorkspaceDialog workspace={workspace} />);
    fireEvent.click(screen.getByRole("button", { name: "احذف Test Business 2" }));
    expect(screen.getByRole("heading", { name: "تحذف Test Business 2؟" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("كلمة المرور"), {
      target: { value: "test-password-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "احذف مساحة العمل" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      requests
        .filter((r) => r.method !== "GET")
        .map((r) => `${r.method} ${new URL(r.url).pathname}`),
    ).toEqual(["POST /v1/auth/password-confirmation", "DELETE /v1/workspaces/w2"]);
  });
});
