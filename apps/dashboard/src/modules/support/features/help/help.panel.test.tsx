import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emitRealtime } from "@/lib/realtime";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { HelpMenu } from "./help.panel";
import { OPEN_HELP_KEY } from "./use-help";

const MINE = "GET /v1/support";
const WRITE = "POST /v1/support/lines";
const HOURS = { days: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [{ from: "10:00", to: "18:00" }] } };
const line = (id: string, author: "user" | "staff", body: string, staffName: string | null = null) => ({ id, author, body, pictureId: null, staffName, createdAt: "2026-12-22T10:00:00.000Z" });
const conversation = (lines: ReturnType<typeof line>[], unread = false) => ({ id: "c1", status: lines.at(-1)?.author === "staff" ? "waiting_on_merchant" : "waiting_on_staff", unread, createdAt: "2026-12-22T10:00:00.000Z", closedAt: null, lines });
const mine = (current: ReturnType<typeof conversation> | null, extra: object = {}) => ok({ open: true, opensAt: null, hours: HOURS, timeZone: "Africa/Cairo", current, earlier: [], ...extra });

// Radix opens its popover on click.
const openHelp = async (name: string | RegExp = "Help") => fireEvent.click(await screen.findByRole("button", { name }));

describe("HelpMenu", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.sessionStorage.clear();
  });

  it("starts a conversation from the workspace and page the user is on", async () => {
    let current: ReturnType<typeof conversation> | null = null;
    const requests = mockApi({
      [MINE]: () => mine(current),
      [WRITE]: () => {
        current = conversation([line("l1", "user", "My store will not publish.")]);
        return ok(current, 201);
      },
    });
    await renderWithRouter(<HelpMenu workspaceId="w1" />);
    await openHelp();
    expect(await screen.findByText(/Ask us anything about Orvistra/)).toBeInTheDocument();
    expect(screen.getByText("Support is here now.")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox", { name: "Write to support" }), { target: { value: "My store will not publish." } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("My store will not publish.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Write to support" })).toHaveValue("");
    const sent = requests.find((r) => r.method === "POST" && r.url.endsWith("/v1/support/lines"))!;
    const form = await sent.formData();
    expect(form.get("workspaceId")).toBe("w1");
    expect(form.get("body")).toBe("My store will not publish.");
    expect(form.get("page")).toBe(window.location.pathname);
  });

  it("shows support answered with a dot, and marks the answer read once the panel shows it", async () => {
    const requests = mockApi({
      [MINE]: () => mine(conversation([line("l1", "user", "Help?"), line("l2", "staff", "Fill in your policies.", "Test Support")], true)),
      "POST /v1/support/conversations/c1/read": () => ({ status: 204 }),
    });
    await renderWithRouter(<HelpMenu workspaceId="w1" />);
    await openHelp("Help: support answered you");
    expect(await screen.findByText("Fill in your policies.")).toBeInTheDocument();
    expect(screen.getByText(/Test Support, Orvistra support/)).toBeInTheDocument();
    await waitFor(() => expect(requests.some((r) => r.method === "POST" && r.url.endsWith("/v1/support/conversations/c1/read"))).toBe(true));
  });

  it("says when support answers, outside its hours, and still takes the message", async () => {
    mockApi({ [MINE]: () => mine(null, { open: false, opensAt: { weekday: 6, from: "10:00" } }) });
    await renderWithRouter(<HelpMenu workspaceId="w1" />);
    await openHelp();
    expect(await screen.findByText("Support is away now. Answers come from Saturday at 10:00, Cairo time. Your message waits for us.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("says what failed, with a way to try again; and why a line was not sent, keeping it", async () => {
    let fail = true;
    mockApi({
      [MINE]: () => (fail ? apiError(500, "internal_error") : mine(null)),
      [WRITE]: () => apiError(503, "storage_unavailable"),
    });
    await renderWithRouter(<HelpMenu workspaceId="w1" />);
    await openHelp();
    expect(await screen.findByText(/We couldn't load your conversation\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    const box = await screen.findByRole("textbox", { name: "Write to support" });
    fireEvent.change(box, { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText(/Your message wasn't sent\./)).toBeInTheDocument();
    expect(box).toHaveValue("Hello");
  });

  it("reads again when the live connection says support wrote, and opens by itself from the email's link", async () => {
    let answered = false;
    mockApi({ [MINE]: () => mine(conversation(answered ? [line("l1", "user", "Help?"), line("l2", "staff", "On it.")] : [line("l1", "user", "Help?")])) });
    window.sessionStorage.setItem(OPEN_HELP_KEY, "1");
    await renderWithRouter(<HelpMenu workspaceId="w1" />);
    expect(await screen.findByText("Help?")).toBeInTheDocument();
    answered = true;
    act(() => emitRealtime("support.changed", { conversationId: "c1" }));
    expect(await screen.findByText("On it.")).toBeInTheDocument();
  });
});
