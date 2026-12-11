import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { useQuery } from "@tanstack/react-query";
import { staffListQuery } from "../../shared/staff-query";
import { UpdateStaffControls } from "./update-staff.controls";

const editor = {
  id: "id-editor-1",
  username: "test-editor-1",
  displayName: "Test Editor",
  role: "editor" as const,
  active: true,
  lastLoginAt: null,
  createdAt: "2026-01-02T00:00:00.000Z",
};

/** A reply the test releases when it chooses, to look at the screen while the call is on its way. */
function held<T>() {
  let release!: (reply: T) => void;
  const reply = new Promise<T>((resolve) => (release = resolve));
  return { reply, release };
}

/** The list as a screen holds it: what the cache has, with the controls on each row. */
function List() {
  const { data = [] } = useQuery(staffListQuery);
  return (
    <table>
      <tbody>
        {data.map((account) => (
          <tr key={account.id}>
            <td>{account.displayName}</td>
            <td>{account.active ? "Active" : "Disabled"}</td>
            <td>
              <UpdateStaffControls account={account} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const renderList = () => renderWithApp(<List />);

const row = () => screen.getByText("Test Editor").closest("tr")!;

describe("UpdateStaffControls", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the change before the API answers", async () => {
    let saved = editor;
    const patch = held<ReturnType<typeof ok>>();
    mockApi({
      "GET /v1/admin/staff": () => ok([saved]),
      "PATCH /v1/admin/staff/id-editor-1": async () => {
        const reply = await patch.reply;
        saved = { ...editor, active: false };
        return reply;
      },
    });
    renderList();
    await screen.findByText("Test Editor");

    fireEvent.click(within(row()).getByRole("button", { name: "Disable" }));
    expect(await within(row()).findByText("Disabled")).toBeInTheDocument();
    expect(within(row()).getByRole("button", { name: "Enable" })).toBeInTheDocument();

    patch.release(ok({ ...editor, active: false }));
    expect(await within(row()).findByRole("button", { name: "Enable" })).toBeInTheDocument();
  });

  it("goes back and says why when the API refuses", async () => {
    const patch = held<ReturnType<typeof apiError>>();
    mockApi({
      "GET /v1/admin/staff": () => ok([editor]),
      "PATCH /v1/admin/staff/id-editor-1": () => patch.reply,
    });
    renderList();
    await screen.findByText("Test Editor");

    fireEvent.click(within(row()).getByRole("button", { name: "Make admin" }));
    expect(await within(row()).findByRole("button", { name: "Make editor" })).toBeInTheDocument();

    patch.release(apiError(403, "forbidden"));
    expect(await within(row()).findByRole("alert")).toBeInTheDocument();
    expect(within(row()).getByRole("button", { name: "Make admin" })).toBeInTheDocument();
  });
});
