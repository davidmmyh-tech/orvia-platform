import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { StaffListPage } from "./staff-list.page";

const accounts = [
  {
    id: "id-admin-1",
    username: "test-admin-1",
    displayName: "Test Admin",
    role: "admin",
    active: true,
    lastLoginAt: "2026-01-05T09:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "id-editor-1",
    username: "test-editor-1",
    displayName: "Test Editor",
    role: "editor",
    active: false,
    lastLoginAt: null,
    createdAt: "2026-01-02T00:00:00.000Z",
  },
];

describe("StaffListPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists accounts with role, status and actions, marking your own row", async () => {
    mockApi({ "GET /v1/admin/staff": () => ok(accounts) });
    renderWithApp(
      <StaffListPage
        currentStaffId="id-admin-1"
        rowActions={(account, isSelf) =>
          isSelf ? null : <button type="button">act {account.username}</button>
        }
      />,
    );

    expect(await screen.findByText("Test Editor")).toBeInTheDocument();
    expect(screen.getByText("(you)")).toBeInTheDocument();
    expect(screen.getByText("Disabled")).toBeInTheDocument();
    expect(screen.getByText("Never")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "act test-editor-1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "act test-admin-1" })).not.toBeInTheDocument();
  });

  it("shows the API's refusal as text", async () => {
    mockApi({ "GET /v1/admin/staff": () => apiError(403, "forbidden") });
    renderWithApp(<StaffListPage currentStaffId="id-editor-1" />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
