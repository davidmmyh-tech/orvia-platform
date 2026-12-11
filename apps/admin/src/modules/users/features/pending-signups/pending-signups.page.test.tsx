import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import type { PendingSignup } from "../../shared/users.service";
import { PendingSignupsPage } from "./pending-signups.page";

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

describe("PendingSignupsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("asks for an email first, and searches it in lowercase", () => {
    mockApi({});
    const onSearch = vi.fn();
    renderWithApp(<PendingSignupsPage email="" onSearch={onSearch} action={() => null} />);
    expect(screen.getByText("Enter an email to see its sign-ups.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " Owner-1@Example.test " } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(onSearch).toHaveBeenCalledWith("owner-1@example.test");
  });

  it("lists the sign-ups waiting for that email, each with its action", async () => {
    const requests = mockApi({ "GET /v1/admin/pending-signups": () => ok([signup]) });
    renderWithApp(<PendingSignupsPage email="owner-1@example.test" onSearch={vi.fn()} action={(s) => <button type="button">Act on {s.id}</button>} />);
    expect(await screen.findByText("Test Owner")).toBeInTheDocument();
    expect(screen.getByText("Egypt")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Act on p1" })).toBeInTheDocument();
    expect(new URL(requests[0]!.url).searchParams.get("email")).toBe("owner-1@example.test");
  });

  it("says when nothing is waiting, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "GET /v1/admin/pending-signups": () => ok([]) });
    renderWithApp(<PendingSignupsPage email="owner-1@example.test" onSearch={vi.fn()} action={() => null} />);
    expect(await screen.findByText(/لا توجد تسجيلات بانتظار owner-1@example.test/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "التسجيلات المعلّقة" })).toBeInTheDocument();
  });
});
