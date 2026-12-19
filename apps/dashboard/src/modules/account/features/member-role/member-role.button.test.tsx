import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { useQuery } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { membersQuery } from "../../shared/account-queries";
import type { Member } from "../../shared/account.service";
import { MemberRoleButton } from "./member-role.button";
import { applyRole } from "./use-member-role";

const member: Member = {
  id: "m2",
  name: "Test Member",
  email: "member@example.test",
  role: "member",
  joinedAt: "2026-12-01T00:00:00.000Z",
  workspaces: [{ id: "w1", name: "Test Business 1" }],
};

/** A reply the test releases when it chooses, to look at the screen while the call is on its way. */
function held<T>() {
  let release!: (reply: T) => void;
  const reply = new Promise<T>((resolve) => (release = resolve));
  return { reply, release };
}

/** The members list as the page holds it: the cache, with the button on each row. */
function List() {
  const { data = [] } = useQuery(membersQuery("a1"));
  return (
    <table>
      <tbody>
        {data.map((m) => (
          <tr key={m.id}>
            <td>{m.name}</td>
            <td>{m.role}</td>
            <td>
              <MemberRoleButton accountId="a1" member={m} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const row = () => screen.getByText("Test Member").closest("tr")!;

describe("MemberRoleButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("applyRole changes one row only", () => {
    const other = { ...member, id: "m3" };
    expect(applyRole([member, other], "m2", "admin").map((m) => m.role)).toEqual([
      "admin",
      "member",
    ]);
  });

  it("shows the new role before the API answers", async () => {
    let saved = member;
    const put = held<ReturnType<typeof ok>>();
    mockApi({
      "GET /v1/accounts/a1/members": () => ok([saved]),
      "PUT /v1/accounts/a1/members/m2/role": async () => {
        const reply = await put.reply;
        saved = { ...member, role: "admin" };
        return reply;
      },
    });
    renderWithApp(<List />);
    fireEvent.click(await screen.findByRole("button", { name: "Make Test Member an admin" }));
    expect(await within(row()).findByText("admin")).toBeInTheDocument();
    put.release({ status: 204 } as ReturnType<typeof ok>);
    expect(
      await within(row()).findByRole("button", { name: "Make Test Member a member" }),
    ).toBeInTheDocument();
  });

  it("goes back and says why when the API refuses, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({
      "GET /v1/accounts/a1/members": () => ok([member]),
      "PUT /v1/accounts/a1/members/m2/role": () => apiError(403, "forbidden"),
    });
    renderWithApp(<List />);
    fireEvent.click(await screen.findByRole("button", { name: "جعل Test Member مسؤولًا" }));
    expect(await within(row()).findByRole("alert")).toBeInTheDocument();
    await waitFor(() => expect(within(row()).getByText("member")).toBeInTheDocument());
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
