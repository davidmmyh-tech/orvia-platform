import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { ConversationPage } from "./conversation.page";

const PATH = "/v1/admin/support/conversations/c1";
const line = (id: string, author: "user" | "staff", body: string, extra: object = {}) => ({ id, author, body, pictureId: null, staffName: author === "staff" ? "Test Support" : null, internal: false, createdAt: "2026-12-22T09:00:00.000Z", ...extra });
const conversation = (extra: object = {}) => ({
  id: "c1",
  status: "waiting_on_staff",
  closedReason: null,
  staff: null,
  createdAt: "2026-12-22T09:00:00.000Z",
  lines: [line("l1", "user", "متجري مش بيتنشر")],
  context: { userId: "u1", userName: "Test Owner", userEmail: "owner-1@example.test", userLocale: "ar", accountId: "a1", plan: null, workspaces: [{ id: "w1", name: "Test Business 1" }], workspaceName: "Test Business 1", page: "/w/w1/website" },
  ...extra,
});

function renderPage(canAssign = false) {
  renderWithApp(<ConversationPage conversationId="c1" staffId="s1" canAssign={canAssign} backLink={<a href="/support">Support</a>} accountLink={canAssign ? (id, children) => <a href={`/accounts/${id}`}>{children}</a> : null} />);
}

describe("ConversationPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the merchant's words as written and who wrote, then takes it and answers", async () => {
    let current = conversation();
    const requests = mockApi({
      [`GET ${PATH}`]: () => ok(current),
      [`POST ${PATH}/take`]: () => {
        current = conversation({ staff: { id: "s1", name: "Test Support" } });
        return ok(current);
      },
      [`POST ${PATH}/lines`]: () => {
        current = conversation({ status: "waiting_on_merchant", staff: { id: "s1", name: "Test Support" }, lines: [...current.lines, line("l2", "staff", "Fill in your policies.")] });
        return ok(current, 201);
      },
    });
    renderPage();
    expect(await screen.findByText("متجري مش بيتنشر")).toHaveAttribute("dir", "auto");
    expect(screen.getByText("owner-1@example.test")).toBeInTheDocument();
    expect(screen.getByText("Free account")).toBeInTheDocument();
    expect(screen.getByText("/w/w1/website")).toBeInTheDocument();
    expect(screen.getByText("Seen by staff admins")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Take it" }));
    expect(await screen.findByText("With you")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Answer the merchant" }), { target: { value: "Fill in your policies." } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Fill in your policies.")).toBeInTheDocument();
    expect(screen.getByText("Waiting on the merchant")).toBeInTheDocument();
    const sent = requests.find((r) => r.method === "POST" && r.url.endsWith("/lines"))!;
    expect((await sent.formData()).get("internal")).toBeNull();
  });

  it("adds a note for staff, and says why a take was refused", async () => {
    const requests = mockApi({
      [`GET ${PATH}`]: () => ok(conversation()),
      [`POST ${PATH}/take`]: () => apiError(409, "support_taken"),
      [`POST ${PATH}/lines`]: () => ok(conversation({ lines: [line("l1", "user", "Hello"), line("l2", "staff", "Their policies are empty.", { internal: true })] }), 201),
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Take it" }));
    expect(await screen.findByText(/That didn't work\. Someone else on the team has this conversation\./)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch", { name: "Note for staff" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Write a note for staff" }), { target: { value: "Their policies are empty." } });
    fireEvent.click(screen.getByRole("button", { name: "Add note" }));
    expect(await screen.findByText(/Note by Test Support/)).toBeInTheDocument();
    const sent = requests.find((r) => r.method === "POST" && r.url.endsWith("/lines"))!;
    expect((await sent.formData()).get("internal")).toBe("true");
  });

  it("says a conversation is gone, with the way back", async () => {
    mockApi({ [`GET ${PATH}`]: () => apiError(404, "support_conversation_not_found") });
    renderPage();
    expect(await screen.findByText(/This conversation is gone/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Support" })).toBeInTheDocument();
  });

  it("says what failed, with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${PATH}`]: () => (fail ? apiError(500, "internal_error") : ok(conversation())) });
    renderPage();
    expect(await screen.findByText(/The conversation could not be read./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Take it" })).toBeInTheDocument();
  });

  it("offers an admin the account and who to give it to; a closed one takes no answer", async () => {
    mockApi({
      [`GET ${PATH}`]: () => ok(conversation({ status: "closed" })),
      "GET /v1/admin/support/staff": () => ok([{ id: "s2", name: "Test Support 2" }]),
    });
    renderPage(true);
    expect(await screen.findByRole("link", { name: "Open the account" })).toHaveAttribute("href", "/accounts/a1");
    expect(screen.getByText(/This conversation is closed\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Give to" })).not.toBeInTheDocument();
  });
});
