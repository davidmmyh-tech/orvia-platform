import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { renderWithApp } from "@/test/render";
import { ReviewBadge, ReviewCard, type ReviewPhase, ReviewUnread } from "./review-card";

/** A card whose work moves when the button is pressed. */
function Moving({ from, to }: { from: ReviewPhase; to: ReviewPhase }) {
  const [phase, setPhase] = useState(from);
  return (
    <>
      <button onClick={() => setPhase(to)}>move</button>
      <ReviewCard workId="t1" role="designer" title="Two pictures" badge={<ReviewBadge state="waiting" />} phase={phase} />
    </>
  );
}
const refused = (status: number, errorCode: string) => new ApiError(status, { errorCode, message: errorCode, requestId: "r1" } as never);

/** ai-and-chat.md, Reviewing in the chat */
describe("ReviewCard", () => {
  afterEach(() => window.localStorage.clear());

  it("says politely that a draft is ready when it becomes so on screen", () => {
    renderWithApp(<Moving from="making" to="ready" />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    fireEvent.click(screen.getByText("move"));
    expect(screen.getByRole("status")).toHaveTextContent("Ready for your review: Two pictures");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });

  it.each([
    ["ready", "ready"],
    ["ready", "settled"],
    ["ready", "making"],
  ] as const)("says nothing of a draft that goes from %s to %s", (from, to) => {
    renderWithApp(<Moving from={from} to={to} />);
    fireEvent.click(screen.getByText("move"));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

});

describe("ReviewUnread", () => {
  afterEach(() => window.localStorage.clear());

  it("says it is loading, and a link cannot lead to it yet", () => {
    const { container } = renderWithApp(<ReviewUnread workId="t1" error={null} onRetry={vi.fn()} />);
    expect(screen.getByText("Loading this draft…")).toBeInTheDocument();
    expect(container.querySelector("[data-review]")).toBeNull();
  });

  it("one deleted since is an answer, not an error", () => {
    const { container } = renderWithApp(<ReviewUnread workId="t1" error={refused(404, "not_found")} onRetry={vi.fn()} />);
    expect(screen.getByText("This is no longer here: it was deleted, here or on its own page.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(container.querySelector('[data-review="t1"]')).not.toBeNull();
  });

  it("one that did not load says why, and can be tried again (Arabic)", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const onRetry = vi.fn();
    renderWithApp(<ReviewUnread workId="t1" error={refused(403, "forbidden")} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("ما قدرناش نحمّل المسودة دي.");
    fireEvent.click(screen.getByRole("button", { name: "جرّب تاني" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
