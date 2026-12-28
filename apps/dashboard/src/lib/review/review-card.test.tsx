import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { renderWithApp } from "@/test/render";
import { ReviewBadge, ReviewCard, ReviewChanging, type ReviewPhase, ReviewUnread, ReviewWaits, ShowNewer } from "./review-card";
import { ReviewPlaceProvider } from "./review-place";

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

  it("a draft a newer card would take the place of says it is outdated, whatever its own state; put aside, it waits again", () => {
    const card = (by: string | null, phase: ReviewPhase = "ready") => <ReviewCard workId="t1" role="designer" title="Two pictures" badge={<ReviewBadge state={phase === "ready" ? "waiting" : "approved"} />} phase={phase} hold={by ? { why: "changing", by } : null} />;
    const { unmount } = renderWithApp(card("p2"));
    expect(screen.getByText("Outdated")).toBeInTheDocument();
    expect(screen.queryByText("Needs review")).not.toBeInTheDocument();
    unmount();
    const again = renderWithApp(card(null));
    expect(screen.getByText("Needs review")).toBeInTheDocument();
    again.unmount();
    // Work that waits for nobody is as it is.
    renderWithApp(card("p2", "settled"));
    expect(screen.getByText("Approved")).toBeInTheDocument();
  });
});

/** ai-and-chat.md, When a card is outdated */
describe("what holds a draft", () => {
  it("a newer card: why it is not answered here, and the way there; no button where nothing can be shown", () => {
    const show = vi.fn();
    const { unmount } = renderWithApp(
      <ReviewPlaceProvider value={{ hold: () => null, show }}>
        <ReviewChanging by="p2" />
      </ReviewPlaceProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "See the newer one" }));
    expect(show).toHaveBeenCalledWith("p2");
    unmount();
    renderWithApp(<ShowNewer cardId="p2" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("only what is being answered is said under the buttons", () => {
    const { container, unmount } = renderWithApp(<ReviewWaits hold={{ why: "answering" }} />);
    expect(container).toHaveTextContent("Waiting for the reply to the last message, as it may change this.");
    unmount();
    expect(renderWithApp(<ReviewWaits hold={null} />).container).toBeEmptyDOMElement();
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
