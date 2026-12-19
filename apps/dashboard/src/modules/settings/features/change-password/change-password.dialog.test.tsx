import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, renderWithApp } from "@/test/render";
import { ChangePasswordDialog } from "./change-password.dialog";

function fill(
  labels = {
    open: "Change password",
    current: "Current password",
    next: "New password",
    confirm: "Confirm new password",
  },
) {
  fireEvent.click(screen.getByRole("button", { name: labels.open }));
  fireEvent.change(screen.getByLabelText(labels.current), {
    target: { value: "wrong-password-1" },
  });
  fireEvent.change(screen.getByLabelText(labels.next), { target: { value: "new-password-123" } });
  fireEvent.change(screen.getByLabelText(labels.confirm), {
    target: { value: "new-password-123" },
  });
}

describe("ChangePasswordDialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("puts a wrong current password under its field", async () => {
    mockApi({ "POST /v1/me/password": () => apiError(401, "invalid_credentials") });
    renderWithApp(<ChangePasswordDialog />);
    fill();
    fireEvent.click(screen.getAllByRole("button", { name: "Change password" }).at(-1)!);
    const current = screen.getByLabelText("Current password");
    expect(await screen.findByText("That password isn't right.")).toBeInTheDocument();
    expect(current).toHaveAttribute("aria-invalid", "true");
    expect(current).toHaveValue("");
  });

  it("says it worked, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const requests = mockApi({ "POST /v1/me/password": () => ({ status: 204 }) });
    renderWithApp(<ChangePasswordDialog />);
    fill({
      open: "تغيير كلمة المرور",
      current: "كلمة المرور الحالية",
      next: "كلمة المرور الجديدة",
      confirm: "تأكيد كلمة المرور الجديدة",
    });
    fireEvent.click(screen.getAllByRole("button", { name: "تغيير كلمة المرور" }).at(-1)!);
    expect(
      await screen.findByText("تم تغيير كلمة المرور. أرسلنا إليك رسالة للتأكيد."),
    ).toBeInTheDocument();
    expect(await requests.find((r) => r.url.endsWith("/v1/me/password"))!.json()).toEqual({
      currentPassword: "wrong-password-1",
      newPassword: "new-password-123",
    });
  });
});
