import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ReviewHold, ReviewPlaceProvider } from "@/lib/review/review-place";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { PageReviewCard } from "./page-review-card";

const PAGE = "/v1/workspaces/w1/store/pages/p1";
const page = (over: object = {}) => ({ id: "p1", kind: "extra", campaignId: null, title: { en: "Winter sale", ar: "" }, description: { en: "", ar: "" }, slug: "winter-sale", state: "draft", inMenu: false, listed: true, updatedAt: "2026-12-20T10:00:00.000Z", slugOpen: true, draft: { en: { html: "<p>Winter</p>", css: "" }, ar: null }, revision: 3, missing: [], canEdit: true, ...over });
const run = (over: object = {}) => ({ id: "r1", status: "done", error: null, picturesAsked: 0, pictures: 0, pictureError: null, credits: 4, createdAt: "2026-12-20T10:00:00.000Z", finishedAt: "2026-12-20T10:01:00.000Z", ...over });
async function card(shown: object = page(), last: object | null = run(), more: Parameters<typeof mockApi>[0] = {}, holds: Record<string, ReviewHold> = {}, show: (id: string) => void = vi.fn()) {
  const requests = mockApi({ "GET /v1/me": () => apiError(401, "unauthenticated"), [`GET ${PAGE}`]: () => ok(shown), [`GET ${PAGE}/run`]: () => ok({ latest: last }), "GET /v1/workspaces/w1/store/preview": () => ok({ url: "https://preview.stores.test/token" }), ...more });
  await renderWithRouter(
    <ReviewPlaceProvider value={{ hold: (id) => holds[id] ?? null, show }}>
      <PageReviewCard workspaceId="w1" pageId="p1" />
    </ReviewPlaceProvider>,
    "/w/w1",
  );
  return requests;
}

/** ai-and-chat.md, Reviewing in the chat; sites/custom-pages.md */
describe("PageReviewCard", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the page in the store's preview and leads to its own editor to publish: nothing here approves or publishes it", async () => {
    await card();
    const frame = await screen.findByTitle("Preview: Winter sale");
    expect(frame.getAttribute("src")).toMatch(/^https:\/\/preview\.stores\.test\/token\/.*winter-sale$/);
    expect(screen.getByText("Nobody can see this page yet. You publish it from the page itself, where you confirm it.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open it to publish" })).toHaveAttribute("href", "/w/w1/website/pages/p1");
    expect(screen.queryByRole("button", { name: /Approve|Publish/ })).not.toBeInTheDocument();
  });

  it("changes are another run on the same page, with the person's words", async () => {
    let sent: unknown;
    await card(page(), run(), {
      [`POST ${PAGE}/run`]: async (request) => {
        sent = await request.json();
        return ok(run({ id: "r2", status: "queued" }), 201);
      },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Ask for changes: Winter sale" }));
    fireEvent.change(screen.getByLabelText("What should change?"), { target: { value: "A shorter opening" } });
    fireEvent.click(screen.getByRole("button", { name: "Send back" }));
    await waitFor(() => expect(sent).toEqual({ note: "A shorter opening", pictures: false }));
    expect(await screen.findByText("It comes back to this card when it is ready.")).toBeInTheDocument();
  });

  /** ai-and-chat.md, When a card is outdated */
  it("a newer card would write it again: outdated, no longer led to be published or changed here", async () => {
    const show = vi.fn();
    await card(page(), run(), {}, { p1: { why: "changing", by: "p2" } }, show);
    expect(await screen.findByText("Outdated")).toBeInTheDocument();
    expect(screen.getByTitle("Preview: Winter sale")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open it to publish" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the page" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Ask/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See the newer one" }));
    expect(show).toHaveBeenCalledWith("p2");
  });

  it("a member sees it, and that it is the owner's or an admin's to change and publish", async () => {
    await card(page({ canEdit: false }));
    expect(await screen.findByText("The account's owner or an admin changes and publishes pages.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Ask/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the page" })).toBeInTheDocument();
  });

  it("a run that wrote nothing says why", async () => {
    await card(page({ missing: ["body"] }), run({ status: "failed", error: "nothing_usable" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your Web designer couldn't write this page.");
    expect(screen.queryByTitle("Preview: Winter sale")).not.toBeInTheDocument();
  });

  it("a published page has nothing left to publish", async () => {
    await card(page({ state: "public" }));
    expect(await screen.findByText("Published")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the page" })).toBeInTheDocument();
  });
});
