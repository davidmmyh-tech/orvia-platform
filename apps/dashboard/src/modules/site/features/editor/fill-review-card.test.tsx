import { defaultSettings, essential, PREVIEW_SOURCE } from "@orvistra/templates";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ReviewHold, ReviewPlaceProvider } from "@/lib/review/review-place";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import type { SiteFill, StoreSite } from "../../shared/site.service";
import { FillReviewCard } from "./fill-review-card";

const STORE = "/v1/workspaces/w1/store";
const F1 = "00000000-0000-4000-8000-0000000000f1";
const F2 = "00000000-0000-4000-8000-0000000000f2";
const site = (over: Partial<StoreSite> = {}): StoreSite =>
  ({
    template: "essential",
    version: essential.version,
    settings: defaultSettings(essential),
    facts: { name: "Test Business 1", offer: null, country: "EG", languages: ["en"], defaultLanguage: "en", logo: { main: null, dark: null }, colors: { main: null, accent: null, background: null, text: null }, fonts: { heading: null, body: null }, channels: [] },
    pictures: {},
    models: [],
    videos: {},
    canEdit: true,
    fontChoices: ["Cairo"],
    ...over,
  }) as StoreSite;
const run = (over: Partial<SiteFill> = {}): SiteFill => ({ id: F1, template: "essential", status: "done", group: null, error: null, filled: 1, picturesAsked: 0, pictures: 0, pictureError: null, videos: [], videoError: null, credits: 9, proposal: "open", proposed: { "home.hero.title": { en: "Proposed title", ar: "" } }, createdAt: "2027-01-19T10:00:00.000Z", finishedAt: "2027-01-19T10:01:00.000Z", ...over });

async function card(first: SiteFill, more: Parameters<typeof mockApi>[0] = {}, over: Partial<StoreSite> = {}, holds: Record<string, ReviewHold> = {}) {
  const show = vi.fn();
  let now = first;
  const requests = mockApi({
    "GET /v1/me": () => apiError(401, "unauthenticated"),
    [`GET ${STORE}`]: () => apiError(404, "not_found"),
    [`GET ${STORE}/site`]: () => ok(site(over)),
    [`GET ${STORE}/preview`]: () => ok({ url: "https://preview.stores.test/token" }),
    [`GET ${STORE}/site/fill/${F1}`]: () => ok(now),
    ...more,
  });
  await renderWithRouter(
    <ReviewPlaceProvider value={{ hold: (id) => holds[id] ?? null, show }}>
      <FillReviewCard workspaceId="w1" fillId={F1} />
    </ReviewPlaceProvider>,
    "/w/w1",
  );
  return { requests, show, move: (next: SiteFill) => (now = next) };
}

/** ai-and-chat.md, Reviewing in the chat; sites/fill.md */
describe("FillReviewCard", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the store with the proposal, what it changes and that approving is public at once, and approves it", async () => {
    await card(run(), { [`POST ${STORE}/site/fill/${F1}/approve`]: () => ok(run({ proposal: "applied", proposed: null })) });
    const frame = await screen.findByTitle<HTMLIFrameElement>("Your store with these changes");
    const posted = vi.spyOn(frame.contentWindow!, "postMessage");
    window.dispatchEvent(new MessageEvent("message", { data: { source: PREVIEW_SOURCE, type: "ready", page: "home", language: "en" }, origin: "https://preview.stores.test", source: frame.contentWindow }));
    await waitFor(() => expect((posted.mock.calls.at(-1)?.[0] as { settings: { home: { hero: { title: { en: string } } } } } | undefined)?.settings.home.hero.title.en).toBe("Proposed title"));
    expect(screen.getByText(/^Home: opening/)).toBeInTheDocument();
    expect(screen.getByText(/these changes show to shoppers as soon as you approve/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve: Your store's site" }));
    expect(await screen.findByText("Approved")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Approve/ })).not.toBeInTheDocument();
  });

  it("changes start another run, which the card follows; the pictures are kept unless asked for", async () => {
    let sent: unknown;
    const { requests } = await card(run(), {
      [`POST ${STORE}/site/fill/${F1}/again`]: async (request) => {
        sent = await request.json();
        return ok(run({ id: F2, status: "queued", proposal: null, proposed: null }), 201);
      },
      [`GET ${STORE}/site/fill/${F2}`]: () => ok(run({ id: F2, status: "working", proposal: null, proposed: null })),
    });
    fireEvent.click(await screen.findByRole("button", { name: "Ask for changes: Your store's site" }));
    fireEvent.change(screen.getByLabelText("What should change?"), { target: { value: "A shorter opening" } });
    fireEvent.click(screen.getByRole("button", { name: "Send back" }));
    expect(await screen.findByText("It comes back to this card when it is ready.")).toBeInTheDocument();
    expect(sent).toEqual({ note: "A shorter opening", pictures: false });
    await waitFor(() => expect(requests.some((each) => each.url.endsWith(F2))).toBe(true));
  });

  /** ai-and-chat.md, When a card is outdated */
  it("a newer card would draft it again: outdated, still there to look at, with nothing to approve", async () => {
    const { show } = await card(run(), {}, {}, { [F1]: { why: "changing", by: "p2" } });
    expect(await screen.findByTitle("Your store with these changes")).toBeInTheDocument();
    expect(screen.getByText("Outdated")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Approve|Ask for changes|Discard)/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See the newer one" }));
    expect(show).toHaveBeenCalledWith("p2");
  });

  it("while the last message is answered, Approve waits in its place", async () => {
    await card(run(), {}, {}, { [F1]: { why: "answering" } });
    expect(await screen.findByRole("button", { name: /^Approve/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Discard/ })).toBeEnabled();
    expect(screen.getByText("Waiting for the reply to the last message, as it may change this.")).toBeInTheDocument();
  });

  it("a member sees it and who answers it, with no button", async () => {
    await card(run(), {}, { canEdit: false });
    expect(await screen.findByText("The account's owner or an admin answers this one.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Approve|Ask|Discard)/ })).not.toBeInTheDocument();
  });

  it("answered by someone else meanwhile: the card reads how it stands", async () => {
    let move: (next: SiteFill) => void = () => undefined;
    const shown = await card(run(), {
      [`POST ${STORE}/site/fill/${F1}/approve`]: () => {
        move(run({ proposal: "discarded", proposed: null }));
        return apiError(409, "conflict");
      },
    });
    move = shown.move;
    fireEvent.click(await screen.findByRole("button", { name: /^Approve/ }));
    expect(await screen.findByText("Discarded. Your store is as it was.")).toBeInTheDocument();
  });

  it("changes that could not be made: says so and keeps the last proposal to answer; a run that made nothing says why", async () => {
    await card(run({ status: "failed", error: "failed" }));
    expect(await screen.findByText(/^Your changes could not be made, so this is the last draft as it was\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Approve/ })).toBeInTheDocument();
  });

  it("on a draft store it was written straight in: nothing to approve", async () => {
    await card(run({ proposal: null, proposed: null }));
    const article = await screen.findByRole("article", { name: "Your store's site" });
    expect(within(article).getByText(/written straight into your site/)).toBeInTheDocument();
    expect(within(article).getByRole("link", { name: "Open the site editor" })).toHaveAttribute("href", "/w/w1/website/editor");
  });
});
