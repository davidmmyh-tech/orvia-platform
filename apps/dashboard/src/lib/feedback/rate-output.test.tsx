import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { RateOutput } from "./rate-output";
import { reportSchema, toReport } from "./rate-output.schema";

const DRAFT_GET = "GET /v1/workspaces/w1/feedback/task_draft";
const DRAFT_PUT = "PUT /v1/workspaces/w1/feedback/task_draft/d1";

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

describe("RateOutput on a draft", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("reads the person's own rating of the draft, names what it rates, and saves a new one", async () => {
    const requests = mockApi({
      [DRAFT_GET]: () => ok({ items: [{ outputId: "d1", rating: "good", reportReason: null, notes: null }] }),
      [DRAFT_PUT]: () => ok({ rating: "not_good", reportReason: null, notes: null }),
    });
    renderWithApp(<RateOutput workspaceId="w1" kind="task_draft" outputId="d1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Good draft" })).toHaveAttribute("aria-pressed", "true"));
    expect(new URL(requests[0]!.url).searchParams.get("ids")).toBe("d1");
    fireEvent.click(screen.getByRole("button", { name: "Not a good draft" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Not a good draft" })).toHaveAttribute("aria-pressed", "true"));
    fireEvent.click(screen.getByRole("button", { name: "Report" }));
    expect(await screen.findByRole("dialog", { name: "Report this draft" })).toBeInTheDocument();
  });

  it("names a picture as a picture, in Arabic too", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "GET /v1/workspaces/w1/feedback/draft_picture": () => ok({ items: [] }) });
    renderWithApp(<RateOutput workspaceId="w1" kind="draft_picture" outputId="p1" />);
    expect(await screen.findByRole("button", { name: "صورة كويسة" })).toHaveAttribute("aria-pressed", "false");
  });
});
