import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { DeletionPage } from "./deletion.page";

const scheduled = {
  id: "a1",
  workspaces: ["Test Business 1"],
  dueAt: "2026-12-26T00:00:00.000Z",
  scheduledFor: "2026-12-26T00:00:00.000Z",
  memberCount: 0,
  userGoes: true,
  staysIn: [],
};

describe("DeletionPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the date and cancels", async () => {
    const requests = mockApi({
      "GET /v1/accounts/a1/deletion": () => ok(scheduled),
      "DELETE /v1/accounts/a1/deletion": () => ({ status: 204 }),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    const onCanceled = vi.fn();
    renderWithApp(<DeletionPage accountId="a1" exportButton={null} onCanceled={onCanceled} />);
    expect(
      await screen.findByText(
        "Nobody can work in it. It is deleted on December 26, 2026, unless you cancel.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel deletion" }));
    await waitFor(() => expect(onCanceled).toHaveBeenCalled());
    expect(requests.some((r) => r.method === "DELETE")).toBe(true);
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "GET /v1/accounts/a1/deletion": () => ok(scheduled) });
    renderWithApp(<DeletionPage accountId="a1" exportButton={null} onCanceled={vi.fn()} />);
    expect(
      await screen.findByRole("heading", { name: "هذا الحساب قيد الحذف" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "إلغاء الحذف" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
