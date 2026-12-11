import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { FlagListPage } from "./flag-list.page";

const signup = { key: "customer_signup" as const, enabled: true, updatedAt: "2026-01-05T09:00:00.000Z", updatedById: "id-admin-1" };

const renderPage = () => renderWithApp(<FlagListPage control={(flag) => <span>control {flag.key}</span>} />);

describe("FlagListPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("lists each flag with its name, description, control and last change", async () => {
    mockApi({ "GET /v1/admin/flags": () => ok([signup]) });
    renderPage();

    const row = (await screen.findByText("Customer sign-up")).closest("tr")!;
    expect(within(row).getByText(/sign-up is closed/)).toBeInTheDocument();
    expect(within(row).getByText("control customer_signup")).toBeInTheDocument();
    expect(within(row).getByText(/2026/)).toBeInTheDocument();
  });

  it("says why when the list cannot load", async () => {
    mockApi({ "GET /v1/admin/flags": () => apiError(403, "forbidden") });
    renderPage();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "GET /v1/admin/flags": () => ok([signup]) });
    renderPage();

    expect(screen.getByRole("heading", { name: "مفاتيح الميزات" })).toBeInTheDocument();
    expect(await screen.findByText("تسجيل العملاء")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "آخر تغيير" })).toBeInTheDocument();
  });
});
