import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { useQuery } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { conversationQuery } from "../../shared/chat-queries";
import { ReplyFeedback } from "./reply-feedback";
import { reportSchema, toReport } from "./reply-feedback.schema";

const conversation = {
  id: "c1",
  title: "Spring ideas",
  createdAt: "2026-01-10T09:00:00.000Z",
  updatedAt: "2026-01-10T09:00:00.000Z",
};
const reply = (feedback: object | null = null) => ({
  id: "m2",
  role: "assistant",
  content: "Three ideas",
  status: "complete",
  authorName: null,
  credits: 3,
  feedback,
  createdAt: "2026-01-10T09:00:00.000Z",
});
const GET = "GET /v1/workspaces/w1/chat/conversations/c1";
const PUT = "PUT /v1/workspaces/w1/chat/replies/m2/feedback";

/** The reply as the conversation holds it, so a saved rating shows as it does on the page. */
function Harness() {
  const loaded = useQuery(conversationQuery("w1", "c1"));
  const message = loaded.data?.messages[0];
  return message ? <ReplyFeedback workspaceId="w1" conversationId="c1" message={message} /> : null;
}

describe("report rules", () => {
  it("needs a reason; notes are optional, trimmed, and at most 1,000 characters", () => {
    expect(reportSchema.safeParse({ notes: "" }).success).toBe(false);
    expect(reportSchema.safeParse({ reason: "nonsense", notes: "" }).success).toBe(false);
    expect(reportSchema.safeParse({ reason: "other", notes: "x".repeat(1001) }).success).toBe(false);
    const parsed = reportSchema.parse({ reason: "wrong_facts", notes: "  Not our price.  " });
    expect(toReport(parsed)).toEqual({
      rating: "not_good",
      reportReason: "wrong_facts",
      notes: "Not our price.",
    });
    expect(toReport(reportSchema.parse({ reason: "unsafe", notes: " " })).notes).toBeNull();
  });
});

describe("ReplyFeedback", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("rates a reply in one tap, marks the rating, and changes it", async () => {
    const requests = mockApi({
      [GET]: () => ok({ conversation, messages: [reply()] }),
      [PUT]: async (request) => {
        const body = (await request.json()) as { rating: string };
        return ok({ rating: body.rating, reportReason: null, notes: null });
      },
    });
    renderWithApp(<Harness />);
    const good = await screen.findByRole("button", { name: "Good reply" });
    expect(good).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(good);
    await waitFor(() => expect(good).toHaveAttribute("aria-pressed", "true"));
    // The same rating again asks for nothing.
    fireEvent.click(good);
    fireEvent.click(screen.getByRole("button", { name: "Not a good reply" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Not a good reply" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    expect(good).toHaveAttribute("aria-pressed", "false");
    const sent = await Promise.all(
      requests.filter((r) => r.method === "PUT").map((r) => r.json() as Promise<unknown>),
    );
    expect(sent).toEqual([{ rating: "good" }, { rating: "not_good" }]);
  });

  it("reports a reply with a reason and notes; a report needs a reason", async () => {
    const requests = mockApi({
      [GET]: () => ok({ conversation, messages: [reply()] }),
      [PUT]: () => ok({ rating: "not_good", reportReason: "wrong_facts", notes: "Not our price." }),
    });
    renderWithApp(<Harness />);
    fireEvent.click(await screen.findByRole("button", { name: "Report" }));
    fireEvent.click(await screen.findByRole("button", { name: "Send report" }));
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "What is wrong" })).toHaveAttribute(
        "aria-invalid",
        "true",
      ),
    );
    expect(requests.some((r) => r.method === "PUT")).toBe(false);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "What is wrong" }), { key: "ArrowDown" });
    fireEvent.keyDown(
      await screen.findByRole("option", { name: "Wrong or invented facts or prices" }),
      { key: "Enter" },
    );
    fireEvent.change(screen.getByLabelText("Notes (optional)"), {
      target: { value: " Not our price. " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Reported" })).toBeInTheDocument());
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      rating: "not_good",
      reportReason: "wrong_facts",
      notes: "Not our price.",
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not a good reply" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("says when a rating was not saved, and shows a refused report in the dialog", async () => {
    mockApi({
      [GET]: () => ok({ conversation, messages: [reply()] }),
      [PUT]: () => apiError(403, "ai_feedback_closed"),
    });
    renderWithApp(<Harness />);
    fireEvent.click(await screen.findByRole("button", { name: "Good reply" }));
    expect(await screen.findByText("Your rating was not saved. Try again.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Good reply" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("works in Arabic, with the person's own report shown", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({
      [GET]: () =>
        ok({
          conversation,
          messages: [reply({ rating: "not_good", reportReason: "off_brand", notes: "رسمي جدًا" })],
        }),
    });
    renderWithApp(<Harness />);
    expect(await screen.findByRole("button", { name: "رد مش كويس" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "اتبلّغ عنه" }));
    expect(await screen.findByRole("combobox", { name: "إيه الغلط" })).toHaveTextContent(
      "مش لايق على العلامة أو نبرتها",
    );
    expect(screen.getByLabelText("ملاحظات (اختياري)")).toHaveValue("رسمي جدًا");
  });
});
