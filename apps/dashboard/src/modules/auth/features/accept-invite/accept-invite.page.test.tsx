import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { AcceptInvitePage } from "./accept-invite.page";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));

const preview = (hasUser: boolean) => ({
  email: "member@example.test",
  invitedByName: "Test Owner",
  workspaces: [{ id: "w2", name: "Test Business 2" }],
  hasUser,
});
const signedOut = () => apiError(401, "unauthorized");
const me = (email: string) =>
  ok({
    user: { id: "u2", email, name: "Test Person", locale: "en" },
    accounts: [],
    workspaces: [],
  });

function open(token: string) {
  window.history.replaceState(null, "", `/invite#token=${token}`);
}

describe("AcceptInvitePage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("lets a new person choose a name and password, then opens the workspace", async () => {
    open("tok-new-1");
    const requests = mockApi({
      "POST /v1/invites/preview": () => ok(preview(false)),
      "GET /v1/auth/me": signedOut,
      "POST /v1/invites/accept": () => ok({ workspaceId: "w2" }),
    });
    const onJoined = vi.fn();
    renderWithApp(<AcceptInvitePage onJoined={onJoined} />);

    expect(
      await screen.findByText("Test Owner invited you to work on Test Business 2."),
    ).toBeInTheDocument();
    expect(screen.getByText("member@example.test")).toHaveAttribute("dir", "ltr");
    expect(window.location.hash).toBe("");
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Test Member" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a-long-password-1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "a-long-password-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    await waitFor(() => expect(onJoined).toHaveBeenCalledWith("w2"));
    expect(await requests.find((r) => r.url.endsWith("/v1/invites/accept"))!.json()).toEqual({
      token: "tok-new-1",
      name: "Test Member",
      password: "a-long-password-1",
      locale: "en",
    });
  });

  it("asks an existing user for their password, and shows a wrong one under it", async () => {
    open("tok-existing-1");
    const requests = mockApi({
      "POST /v1/invites/preview": () => ok(preview(true)),
      "GET /v1/auth/me": signedOut,
      "POST /v1/invites/accept": () => apiError(401, "invalid_credentials"),
    });
    renderWithApp(<AcceptInvitePage onJoined={vi.fn()} />);

    fireEvent.change(await screen.findByLabelText("Password"), {
      target: { value: "wrong-password-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(await screen.findByText("That password isn't right.")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");
    expect(await requests.find((r) => r.url.endsWith("/v1/invites/accept"))!.json()).toEqual({
      token: "tok-existing-1",
      password: "wrong-password-1",
    });
  });

  it("joins with one click when signed in as the invited email", async () => {
    open("tok-signed-in-1");
    const requests = mockApi({
      "POST /v1/invites/preview": () => ok(preview(true)),
      "GET /v1/auth/me": () => me("member@example.test"),
      "POST /v1/invites/accept": () => ok({ workspaceId: "w2" }),
    });
    const onJoined = vi.fn();
    renderWithApp(<AcceptInvitePage onJoined={onJoined} />);
    fireEvent.click(await screen.findByRole("button", { name: "Join" }));
    await waitFor(() => expect(onJoined).toHaveBeenCalledWith("w2"));
    expect(await requests.find((r) => r.url.endsWith("/v1/invites/accept"))!.json()).toEqual({
      token: "tok-signed-in-1",
    });
  });

  it("never joins someone signed in as another email", async () => {
    open("tok-other-1");
    mockApi({
      "POST /v1/invites/preview": () => ok(preview(true)),
      "GET /v1/auth/me": () => me("someone@example.test"),
    });
    renderWithApp(<AcceptInvitePage onJoined={vi.fn()} />);
    expect(
      await screen.findByText(
        "You're signed in as someone@example.test. This invite is for another email: sign out, then join.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join" })).toBeNull();
  });

  it("says a used or revoked invite doesn't work, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    open("tok-used-1");
    mockApi({
      "POST /v1/invites/preview": () => apiError(400, "token_invalid"),
      "GET /v1/auth/me": signedOut,
    });
    renderWithApp(<AcceptInvitePage onJoined={vi.fn()} />);
    expect(await screen.findByText("الدعوة دي ما بقتش شغالة")).toBeInTheDocument();
    expect(
      screen.getByText("اتستخدمت أو اتلغت أو مدتها خلصت. اطلب دعوة جديدة من اللي دعاك."),
    ).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
