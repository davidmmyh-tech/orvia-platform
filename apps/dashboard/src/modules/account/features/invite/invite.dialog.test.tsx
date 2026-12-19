import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { InviteDialog } from "./invite.dialog";

const workspaces = [
  { id: "w1", name: "Test Business 1" },
  { id: "w2", name: "Test Business 2" },
];

describe("InviteDialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("asks for a workspace before sending", async () => {
    const requests = mockApi({});
    renderWithApp(<InviteDialog accountId="a1" workspaces={workspaces} />);
    fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
    fireEvent.change(screen.getByLabelText("Their email"), {
      target: { value: "member@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send invite" }));
    expect(await screen.findByText("Choose at least one.")).toBeInTheDocument();
    expect(requests.filter((r) => r.url.includes("/invites"))).toHaveLength(0);
  });

  it("puts someone already in the account under the email field", async () => {
    mockApi({ "POST /v1/accounts/a1/invites": () => apiError(409, "already_member") });
    renderWithApp(<InviteDialog accountId="a1" workspaces={workspaces} />);
    fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
    fireEvent.change(screen.getByLabelText("Their email"), {
      target: { value: "member@example.test" },
    });
    fireEvent.click(screen.getByLabelText("Test Business 2"));
    fireEvent.click(screen.getByRole("button", { name: "Send invite" }));
    expect(await screen.findByText("That person is already in this account.")).toBeInTheDocument();
    expect(screen.getByLabelText("Their email")).toHaveAttribute("aria-invalid", "true");
  });

  it("sends the invite and says so, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const invite = {
      id: "i1",
      email: "member@example.test",
      workspaces: [workspaces[1]],
      invitedByName: "Test Owner",
      expiresAt: "2026-12-19T00:00:00.000Z",
      createdAt: "2026-12-12T00:00:00.000Z",
    };
    const requests = mockApi({ "POST /v1/accounts/a1/invites": () => ok(invite, 201) });
    renderWithApp(<InviteDialog accountId="a1" workspaces={workspaces} />);
    fireEvent.click(screen.getByRole("button", { name: "دعوة شخص" }));
    fireEvent.change(screen.getByLabelText("بريده الإلكتروني"), {
      target: { value: "member@example.test" },
    });
    fireEvent.click(screen.getByLabelText("Test Business 2"));
    fireEvent.click(screen.getByRole("button", { name: "إرسال الدعوة" }));
    expect(await screen.findByText("أُرسلت الدعوة إلى member@example.test.")).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({
      email: "member@example.test",
      workspaceIds: ["w2"],
    });
  });
});
