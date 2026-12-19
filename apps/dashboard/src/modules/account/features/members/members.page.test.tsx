import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { MembersPage } from "./members.page";

const members = [
  { id: "m1", name: "Test Owner", email: "owner@example.test", role: "owner", workspaces: [] },
  { id: "m3", name: "Test Admin", email: "admin@example.test", role: "admin", workspaces: [] },
  {
    id: "m2",
    name: "Test Member",
    email: "member@example.test",
    role: "member",
    workspaces: [{ id: "w2", name: "Test Business 2" }],
  },
];
const invites = [
  {
    id: "i1",
    email: "new@example.test",
    workspaces: [{ id: "w1", name: "Test Business 1" }],
    invitedByName: "Test Owner",
    expiresAt: "2026-12-19T00:00:00.000Z",
    createdAt: "2026-12-12T00:00:00.000Z",
  },
];

function renderPage() {
  mockApi({
    "GET /v1/accounts/a1/members": () => ok(members),
    "GET /v1/accounts/a1/invites": () => ok(invites),
  });
  renderWithApp(
    <MembersPage
      accountId="a1"
      myEmail="owner@example.test"
      invite={null}
      memberActions={(member) => <button type="button">{`act ${member.id}`}</button>}
      inviteActions={(invite) => <button type="button">{`act ${invite.id}`}</button>}
    />,
  );
}

describe("MembersPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("lists members with their role and workspaces, and invites waiting", async () => {
    renderPage();
    const owner = (await screen.findByText("owner@example.test")).closest("tr")!;
    expect(within(owner).getByText("(You)")).toBeInTheDocument();
    expect(within(owner).getByText("Owner")).toBeInTheDocument();
    expect(within(owner).getByText("Every workspace")).toBeInTheDocument();
    expect(within(owner).queryByRole("button")).toBeNull();

    const admin = screen.getByText("admin@example.test").closest("tr")!;
    expect(within(admin).getByText("Admin")).toBeInTheDocument();
    expect(within(admin).getByText("Every workspace")).toBeInTheDocument();
    expect(within(admin).getByRole("button", { name: "act m3" })).toBeInTheDocument();

    const member = screen.getByText("member@example.test").closest("tr")!;
    expect(within(member).getByText("Test Business 2")).toBeInTheDocument();
    expect(within(member).getByRole("button", { name: "act m2" })).toBeInTheDocument();

    const invite = (await screen.findByText("new@example.test")).closest("tr")!;
    expect(within(invite).getByText(/Invited by Test Owner/)).toBeInTheDocument();
    expect(within(invite).getByRole("button", { name: "act i1" })).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    renderPage();
    expect((await screen.findAllByText("كل مساحات العمل")).length).toBe(2);
    expect(screen.getByText("المالك")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "الأعضاء" })).toBeInTheDocument();
    expect(screen.getByText("(أنت)")).toBeInTheDocument();
    expect(await screen.findByText(/دعاه Test Owner/)).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
