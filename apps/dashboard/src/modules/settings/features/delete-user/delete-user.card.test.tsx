import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { DeleteUserCard } from "./delete-user.card";

describe("DeleteUserCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("a member: says the user goes now and which accounts they leave, then signs out", async () => {
    mockApi({
      "GET /v1/me/deletion": () =>
        ok({
          immediate: true,
          dueAt: "2026-12-26T00:00:00.000Z",
          account: null,
          leaves: [{ id: "a1", workspaces: ["Test Business 1"] }],
        }),
      "POST /v1/auth/password-confirmation": () => ({ status: 204 }),
      "DELETE /v1/me": () => ok({ result: "deleted" }),
    });
    const onDeleted = vi.fn();
    renderWithApp(<DeleteUserCard onDeleted={onDeleted} onScheduled={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete my user" }));
    expect(
      await screen.findByText(
        "Your Orvistra user and sign-in are deleted now, and you are signed out everywhere.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Test Business 1")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Your password"), {
      target: { value: "test-password-123" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Delete my user" }).at(-1)!);
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
  });

  it("an owner, in Arabic: says their account is deleted after 14 days, and the user with it", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({
      "GET /v1/me/deletion": () =>
        ok({
          immediate: false,
          dueAt: "2026-12-26T00:00:00.000Z",
          account: {
            id: "a1",
            workspaces: ["Test Business 1"],
            memberCount: 3,
            scheduledFor: null,
          },
          leaves: [],
        }),
    });
    renderWithApp(<DeleteUserCard onDeleted={vi.fn()} onScheduled={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "حذف مستخدمي" }));
    expect(
      await screen.findByText(
        "يُحذف مستخدمك وتسجيل دخولك معه. حتى ذلك الحين يمكنك تسجيل الدخول للإلغاء.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/الحساب الذي تملكه، مع Test Business 1، يتوقف الآن ويُحذف مع كل عمله في/),
    ).toBeInTheDocument();
    expect(screen.getByText("عدد الأشخاص الآخرين الذين يفقدون الوصول: 3.")).toBeInTheDocument();
  });
});
