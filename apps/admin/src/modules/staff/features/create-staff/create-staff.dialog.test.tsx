import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { CreateStaffDialog } from "./create-staff.dialog";

const account = {
  id: "id-editor-2",
  username: "test-editor-2",
  displayName: "Test Editor",
  role: "editor",
  active: true,
  lastLoginAt: null,
  createdAt: "2026-01-05T09:00:00.000Z",
};

function openAndFill() {
  fireEvent.click(screen.getByRole("button", { name: "Add staff member" }));
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Test Editor" } });
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "test-editor-2" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

describe("CreateStaffDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows a generated password once, and not after closing", async () => {
    const requests = mockApi({
      "POST /v1/admin/staff": () => ok({ account, generatedPassword: "Kx7mPq2vRt9wZb4n" }, 201),
      "GET /v1/admin/staff": () => ok([account]),
    });
    renderWithApp(<CreateStaffDialog />);
    openAndFill();

    expect(await screen.findByTestId("generated-password")).toHaveTextContent("Kx7mPq2vRt9wZb4n");
    const create = requests.find((r) => r.method === "POST" && r.url.endsWith("/v1/admin/staff"))!;
    expect(await create.json()).toEqual({
      displayName: "Test Editor",
      username: "test-editor-2",
      role: "editor",
    });

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "Add staff member" }));
    expect(screen.queryByTestId("generated-password")).not.toBeInTheDocument();
  });

  it("says when the username is taken", async () => {
    mockApi({ "POST /v1/admin/staff": () => apiError(409, "username_taken") });
    renderWithApp(<CreateStaffDialog />);
    openAndFill();
    expect(
      await screen.findByText("That username is already in use. Pick another."),
    ).toBeInTheDocument();
  });
});
