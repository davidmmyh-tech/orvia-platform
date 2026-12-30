import { defaultSettings, essential } from "@orvistra/templates";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { apiError, mockApi, ok, renderWithApp, renderWithRouter } from "@/test/render";
import type { StorePage } from "../../shared/pages.service";
import type { StoreSite } from "../../shared/site.service";
import type { CanvasOptions } from "./canvas";
import type { ElementInfo } from "./element-rules";
import { PageEditorPage } from "./page-editor.page";

/** The canvas itself is the library's, seen in the e2e test; here it is a stand-in that says what it was asked. */
const canvas = vi.hoisted(() => ({
  options: null as unknown,
  asked: [] as unknown[][],
  destroyed: 0,
}));
vi.mock("./canvas", () => ({
  createCanvas: (options: { onReady: () => void }) => {
    canvas.options = options;
    queueMicrotask(options.onReady);
    return new Proxy(
      {},
      {
        get: (_, name) =>
          name === "then"
            ? undefined
            : name === "textOf"
              ? () => "Shop now"
              : name === "destroy"
                ? () => (canvas.destroyed += 1)
                : (...args: unknown[]) => void canvas.asked.push([name, ...args]),
      },
    );
  },
}));
const drawn = () => canvas.options as CanvasOptions;

const PAGE = "/v1/workspaces/w1/store/pages/p1";
const SITE = "/v1/workspaces/w1/store/site";
const HTML = "<section><h1>Winter</h1></section>";
const page = (over: Partial<StorePage> = {}): StorePage => ({
  id: "p1",
  kind: "extra",
  campaignId: null,
  title: { en: "Winter sale", ar: "" },
  description: { en: "", ar: "" },
  slug: "winter-sale",
  state: "draft",
  inMenu: false,
  listed: true,
  updatedAt: "2026-12-20T10:00:00.000Z",
  slugOpen: true,
  draft: { en: { html: HTML, css: "" }, ar: null },
  revision: 3,
  missing: [],
  canEdit: true,
  ...over,
});
const site = (languages: Array<"en" | "ar"> = ["en"]): StoreSite =>
  ({
    template: "essential",
    version: essential.version,
    settings: defaultSettings(essential),
    pictures: {},
    canEdit: true,
    fontChoices: [],
    facts: {
      name: "Test Business 1",
      offer: null,
      country: "EG",
      languages,
      defaultLanguage: "en",
      logo: { main: null, dark: null },
      colors: { main: null, accent: null, background: null, text: null },
      fonts: { heading: null, body: null },
      channels: [],
    },
  }) as unknown as StoreSite;
const saved = (over: object = {}) =>
  ok({
    revision: 4,
    state: "draft",
    removed: [],
    source: { html: HTML, css: "" },
    missing: [],
    ...over,
  });

const mock = (over: Parameters<typeof mockApi>[0] = {}, languages?: Array<"en" | "ar">) =>
  mockApi({
    [`GET ${PAGE}`]: () => ok(page()),
    [`GET ${SITE}`]: () => ok(site(languages)),
    [`GET ${PAGE}/run`]: () => ok({ latest: null }),
    "GET /v1/workspaces/w1/store/preview": () => ok({ url: "https://preview.stores.test/token" }),
    "GET /v1/workspaces/w1/store/pages": () => ok({ items: [], canAdd: true, canEdit: true }),
    "GET /v1/workspaces/w1/catalog/categories": () =>
      ok([{ id: "c1", slug: "bags", name: { en: "Bags", ar: "" }, products: 2 }]),
    "GET /v1/workspaces/w1/discounts": () => ok({ items: [] }),
    [`PUT ${PAGE}/draft`]: () => saved(),
    ...over,
  });
const open = () =>
  renderWithApp(
    <PageEditorPage
      workspaceId="w1"
      pageId="p1"
      leftBytes={null}
      back={(label) => <a href="/pages">{label}</a>}
    />,
  );
const ready = () => screen.findByRole("heading", { name: "Ready sections" });
const change = (html: string) => act(() => drawn().onChange({ html, css: "" }));
const select = (element: Partial<ElementInfo>) =>
  act(() =>
    drawn().onSelect({
      id: "e1",
      kind: "box",
      tag: "div",
      attributes: {},
      classes: [],
      style: {},
      canMoveUp: false,
      canMoveDown: true,
      hasParent: false,
      ...element,
    }),
  );
const sent = async (requests: Request[], method: string) =>
  Promise.all(
    requests
      .filter((request) => request.method === method)
      .map((request) => request.clone().json() as Promise<Record<string, unknown>>),
  );

describe("the page editor", () => {
  beforeEach(() => Object.assign(canvas, { options: null, asked: [], destroyed: 0 }));
  afterEach(() => vi.unstubAllGlobals());

  it("opens the draft in the template's look, with its ready sections and the store's live things", async () => {
    mock();
    open();
    expect(screen.getByRole("status")).toHaveTextContent("Opening the page…");
    await ready();
    expect(drawn()).toMatchObject({ html: HTML, language: "en", direction: "ltr" });
    expect(drawn().look).toContain(essential.customPage.css);
    for (const section of essential.customPage.sections)
      expect(screen.getByRole("button", { name: section.label.en })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Products with a heading" }));
    expect(canvas.asked).toContainEqual([
      "add",
      essential.customPage.sections.find(({ key }) => key === "products")!.html.en,
    ]);
  });

  it("saves a change by itself, naming the revision, and publishes the one that was saved", async () => {
    const requests = mock({
      [`POST ${PAGE}/publish`]: () => ok(page({ state: "public", revision: 4 })),
    });
    open();
    await ready();
    change("<p>New</p>");
    // Publishing at once sends the waiting change first.
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Public")).toBeInTheDocument();
    expect(await sent(requests, "PUT")).toEqual([
      { language: "en", revision: 3, html: "<p>New</p>", css: "" },
    ]);
    expect(await sent(requests, "POST")).toEqual([{ revision: 4 }]);
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
  });

  it("does not publish what it could not save; says why and tries again", async () => {
    let fails = true;
    const requests = mock({
      [`PUT ${PAGE}/draft`]: () =>
        fails
          ? {
              status: 400,
              body: {
                errorCode: "validation_failed",
                message: "x",
                requestId: "r",
                details: [{ field: "html", rule: "too_many_pictures" }],
              },
            }
          : saved(),
    });
    open();
    await ready();
    change("<p>New</p>");
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText(/The page has too many pictures/)).toBeInTheDocument();
    expect(requests.some((request) => request.method === "POST")).toBe(false);
    fails = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText(/too many pictures/)).not.toBeInTheDocument());
  });

  it("stops when someone else saved the page, and writes nothing over theirs", async () => {
    const requests = mock({ [`PUT ${PAGE}/draft`]: () => apiError(409, "page_changed") });
    open();
    await ready();
    change("<p>Mine</p>");
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText(/Someone else changed this page/)).toBeInTheDocument();
    change("<p>Mine again</p>");
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await act(async () => {});
    expect(requests.filter((request) => request.method === "PUT")).toHaveLength(1);
  });

  it("says what a page could not keep, and nothing of a block still to be chosen", async () => {
    let removed = [
      { kind: "element", name: "script" },
      { kind: "block", name: "product" },
    ];
    mock({ [`PUT ${PAGE}/draft`]: () => saved({ removed }) });
    open();
    await ready();
    change("<p>1</p>");
    fireEvent.click(screen.getByRole("link", { name: "Preview" }));
    expect(await screen.findByText(/it was left out: script\./)).toBeInTheDocument();
    removed = [{ kind: "block", name: "product" }];
    change("<p>2</p>");
    fireEvent.click(screen.getByRole("link", { name: "Preview" }));
    await waitFor(() => expect(screen.queryByText(/left out/)).not.toBeInTheDocument());
  });

  it("starts another language from the first one's page, saved as that language's", async () => {
    const requests = mock({}, ["en", "ar"]);
    open();
    await ready();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Arabic" }), { button: 0 });
    expect(await screen.findByText("This page has no Arabic text yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start from the English page" }));
    await waitFor(() =>
      expect(drawn()).toMatchObject({ html: HTML, language: "ar", direction: "rtl" }),
    );
    fireEvent.click(screen.getByRole("link", { name: "Preview" }));
    expect(screen.getByRole("link", { name: "Preview" })).toHaveAttribute(
      "href",
      "https://preview.stores.test/token/ar/pages/winter-sale",
    );
    await waitFor(async () =>
      expect(await sent(requests, "PUT")).toEqual([
        { language: "ar", revision: 3, html: HTML, css: "" },
      ]),
    );
  });

  it("offers a few choices for what is chosen, in the store's own look", async () => {
    mock();
    open();
    await ready();
    await select({ kind: "heading", tag: "h2" });
    const color = screen.getByRole("group", { name: "Colour" });
    expect(
      within(color)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Text", "Main", "Accent"]);
    expect(within(color).getByRole("button", { name: "Text" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(within(color).getByRole("button", { name: "Main" }));
    expect(canvas.asked).toContainEqual(["setStyle", "color", "var(--s-main)"]);
    // Nothing to make bold until words are being typed.
    expect(screen.getByRole("button", { name: "Bold" })).toBeDisabled();
    act(() => drawn().onTyping(true));
    expect(screen.getByRole("button", { name: "Bold" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Move earlier" })).toBeDisabled();
  });

  it("shows which products a block holds: a category or the newest, and how many", async () => {
    mock();
    open();
    await ready();
    await select({
      kind: "block",
      attributes: { "data-block": "products", "data-category": "c1", "data-count": "5" },
    });
    expect(await screen.findByRole("combobox", { name: "Which products" })).toHaveTextContent(
      "Bags",
    );
    expect(screen.getByRole("combobox", { name: "How many" })).toHaveTextContent("5");
    expect(
      drawn().standIn({ "data-block": "products", "data-category": "c1", "data-count": "5" }),
    ).toMatchObject({ title: "Bags", cards: 5 });
    expect(drawn().standIn({ "data-block": "product" })).toMatchObject({
      note: "Choose what it shows",
    });
  });

  it("shows a member the page's state and its preview, and no editor", async () => {
    mock({ [`GET ${PAGE}`]: () => ok(page({ canEdit: false })) });
    open();
    expect(
      await screen.findByText("Open the preview to see this page as it is now."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Preview" })).toBeInTheDocument();
  });

  it("says when the page is gone, or could not be read", async () => {
    mock({ [`GET ${PAGE}`]: () => apiError(404, "not_found") });
    open();
    expect(await screen.findByText("This page is no longer in your store.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All pages" })).toBeInTheDocument();
    mock({ [`GET ${SITE}`]: () => apiError(403, "sites_closed") });
    open();
    expect(await screen.findByText(/We couldn't open the page\./)).toBeInTheDocument();
  });

  it("asks the Web designer with a note, waits, then shows the page it wrote; and the old one can be put back", async () => {
    const run = {
      id: "r1",
      status: "queued",
      error: null,
      picturesAsked: 0,
      pictures: 0,
      pictureError: null,
      credits: 0,
      canUndo: false,
      createdAt: "2026-12-20T10:00:00.000Z",
      finishedAt: null,
    };
    let latest: object | null = null;
    let content = HTML;
    const requests = mock({
      [`GET ${PAGE}`]: () => ok(page({ draft: { en: { html: content, css: "" }, ar: null } })),
      [`GET ${PAGE}/run`]: () => ok({ latest }),
      [`POST ${PAGE}/run`]: () => {
        latest = {
          ...run,
          status: "done",
          picturesAsked: 3,
          pictures: 2,
          pictureError: "storage_full",
          credits: 42,
          canUndo: true,
        };
        content = "<h1>Written</h1>";
        return { status: 201, body: { data: run } };
      },
      [`POST ${PAGE}/run/undo`]: () => {
        latest = { ...run, status: "done", credits: 42, canUndo: false };
        content = HTML;
        return ok(page());
      },
    });
    open();
    await ready();
    change("<p>Mine</p>");
    fireEvent.click(screen.getByRole("button", { name: "Ask your Web designer" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Have your Web designer write this page again?",
    });
    fireEvent.change(within(dialog).getByLabelText("What should change?"), {
      target: { value: "Shorter" },
    });
    // The page keeps its shape unless another kind is asked for.
    const kind = within(dialog).getByRole("combobox", { name: "Kind of page" });
    expect(kind).toHaveTextContent("Keep it as it is");
    fireEvent.keyDown(kind, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: /^An offer/ }));
    // The page has no picture yet, so the Designer is asked for some unless the person says no.
    expect(
      within(dialog).getByRole("switch", { name: "Ask your Designer for pictures" }),
    ).toBeChecked();
    fireEvent.click(within(dialog).getByRole("button", { name: "Write it" }));
    expect(
      await screen.findByText(
        "Your Web designer is writing this page. This takes a few minutes, more with pictures.",
      ),
    ).toBeInTheDocument();
    // Nothing is edited meanwhile, and what was typed before it was saved first.
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
    expect(
      requests
        .filter(({ method }) => method !== "GET")
        .map(({ method, url }) => `${method} ${new URL(url).pathname}`),
    ).toEqual([`PUT ${PAGE}/draft`, `POST ${PAGE}/run`]);
    expect(await sent(requests, "POST")).toEqual([
      { note: "Shorter", kind: "offer", pictures: true },
    ]);

    expect(
      await screen.findByText(
        /Your Web designer wrote this page\..* Pictures made by your Designer: 2 of 3\. Your account's storage is full\..* Credits used: 42\./,
        undefined,
        { timeout: 5_000 },
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(drawn().html).toBe("<h1>Written</h1>"));
    fireEvent.click(await screen.findByRole("button", { name: "Put the old page back" }));
    await waitFor(() => expect(drawn().html).toBe(HTML));
    expect(screen.queryByText(/wrote this page/)).not.toBeInTheDocument();
  });

  it("leaves the pictures on a page alone unless new ones are asked for, and says when none could be made", async () => {
    const run = {
      id: "r1",
      status: "done",
      error: null,
      picturesAsked: 0,
      pictures: 0,
      pictureError: "ai_unavailable",
      credits: 9,
      canUndo: true,
      createdAt: "2026-12-20T10:00:00.000Z",
      finishedAt: "2026-12-20T10:01:00.000Z",
    };
    const requests = mock({
      [`GET ${PAGE}`]: () =>
        ok(page({ draft: { en: { html: '<img alt="x" data-file="f1">', css: "" }, ar: null } })),
      [`GET ${PAGE}/run`]: () => ok({ latest: run }),
      [`POST ${PAGE}/run`]: () => apiError(409, "page_run_going"),
    });
    open();
    expect(
      await screen.findByText(/wrote this page\..* No pictures were made\. .+ Credits used: 9\./),
    ).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Ask your Web designer" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("switch", { name: "Ask your Designer for pictures" }),
    ).not.toBeChecked();
    expect(within(dialog).getByText(/The pictures on the page stay\./)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Write it" }));
    await waitFor(async () => expect(await sent(requests, "POST")).toEqual([{ pictures: false }]));
  });

  it("says why the Web designer wrote nothing, and keeps a refusal in the dialog", async () => {
    const run = {
      id: "r1",
      status: "working",
      error: null as string | null,
      picturesAsked: 0,
      pictures: 0,
      pictureError: null,
      credits: 0,
      canUndo: false,
      createdAt: "2026-12-20T10:00:00.000Z",
      finishedAt: null,
    };
    let latest = run;
    mock({
      [`GET ${PAGE}/run`]: () => ok({ latest }),
      [`POST ${PAGE}/run`]: () => apiError(409, "brief_incomplete"),
    });
    open();
    expect(await screen.findByText(/is writing this page/)).toBeInTheDocument();
    latest = { ...run, status: "failed", error: "nothing_usable" };
    expect(
      await screen.findByText(/couldn't write this page\. Nothing usable came back\./, undefined, {
        timeout: 5_000,
      }),
    ).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Ask your Web designer" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Write it" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
  });

  it("hides the panel to look at the page alone, and shows it again with what was chosen", async () => {
    mock();
    open();
    await ready();
    await select({ kind: "heading", tag: "h2" });
    const hide = screen.getByRole("button", { name: "Hide the side panel" });
    expect(hide).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(hide);
    expect(screen.queryByRole("group", { name: "Colour" })).not.toBeInTheDocument();
    // The canvas's own tools stay, and it is not made again.
    expect(screen.getByRole("button", { name: "As on a phone" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Show the side panel" }));
    expect(screen.getByRole("group", { name: "Colour" })).toBeInTheDocument();
    expect(canvas.destroyed).toBe(0);
  });

  it("takes a public page off the store from its settings, and says there when that fails", async () => {
    let fails = true;
    mock({
      [`GET ${PAGE}`]: () => ok(page({ state: "public" })),
      [`POST ${PAGE}/unpublish`]: () =>
        fails ? apiError(503, "service_unavailable") : ok(page({ state: "draft" })),
    });
    open();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Page settings" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Take off the store" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "The page was not changed for visitors.",
    );
    fails = false;
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Take off the store" })).toBeEnabled(),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Take off the store" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Draft")).toBeInTheDocument();
  });

  it("changes a page's settings at once, and puts a refusal under its field", async () => {
    let taken = true;
    const requests = mock({
      [`PATCH ${PAGE}`]: () =>
        taken
          ? {
              status: 400,
              body: {
                errorCode: "validation_failed",
                message: "x",
                requestId: "r",
                details: [{ field: "slug", rule: "taken" }],
              },
            }
          : ok(page({ title: { en: "Sale", ar: "" }, inMenu: true })),
    });
    open();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Page settings" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: "Sale" } });
    fireEvent.click(within(dialog).getByRole("switch", { name: "In the store's menu" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(
      await within(dialog).findByText("Another page has this address. Choose another."),
    ).toBeInTheDocument();
    taken = false;
    fireEvent.change(within(dialog).getByLabelText("Address"), { target: { value: "sale-2" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Sale" })).toBeInTheDocument();
    expect((await sent(requests, "PATCH")).at(-1)).toMatchObject({
      slug: "sale-2",
      inMenu: true,
      listed: true,
    });
  });

  /** docs/features/sites/custom-pages.md, "A video block"; docs/features/videos.md, "On the store" */
  describe("asking the Videographer for a video block", () => {
    const TEAM = "/v1/workspaces/w1/team";
    const VIDEO = "00000000-0000-4000-8000-0000000000a1";
    const photo = { id: "tote", kind: "photo", name: "tote.jpg", mimeType: "image/jpeg", sizeBytes: 1000, width: 800, height: 600, durationMs: null, hasThumbnail: true, uploadedByName: "Test Owner", createdAt: "2026-01-10T09:00:00.000Z", expiresAt: null, logoSlot: null, photoLabel: null, productId: null };
    const DRAFT = { id: "d1", version: 1, text: "### Clip 1\nRain runs down the tote.", fileId: VIDEO, pageId: null, preview: false, pictures: [], posts: [], credits: 180, createdAt: "2026-01-12T09:00:00.000Z" };
    const task = (extra: object = {}) => ({ taskId: "t1", role: "video", campaignId: null, campaignTitle: null, chatId: null, approvedAutomatically: false, what: "", status: "queued", error: null, changeNote: null, changePicture: null, make: "video", shape: "tall", sourceFileIds: ["tote"], cleanFileIds: [], videoFrom: "pictures", scenes: null, sceneFileId: null, faceFileIds: [], full: false, draft: null, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });
    const withVideos = (over: Parameters<typeof mockApi>[0] = {}, ai_video = true) =>
      mock({
        "GET /v1/flags": () => ok({ agents: true, ai_video, site_pages: true }),
        "GET /v1/workspaces/w1/files": (request) => {
          const items = new URL(request.url).searchParams.get("kind") === "generated_video" ? [] : [photo];
          return ok({ items, total: items.length, page: 1, pageSize: 50, workspaceBytes: 0, canManage: true });
        },
        [`GET ${TEAM}/video-work/options`]: () => ok({ available: true, picturesMax: 6, secondsPerPicture: 5, product: { available: true, maxPhotos: 4, recommendedPhotos: 4, scenesDefault: 1, scenesMax: 3, secondsPerScene: 5 }, shapes: [{ id: "tall", width: 720, height: 1280 }, { id: "wide", width: 1280, height: 720 }] }),
        ...over,
      });
    const inRouter = () => renderWithRouter(<PageEditorPage workspaceId="w1" pageId="p1" leftBytes={null} back={(label) => <a href="/pages">{label}</a>} />);
    const block = (id: string, attributes: Record<string, string> = {}) => select({ id, kind: "block", attributes: { "data-block": "video", ...attributes } });

    it("asks from the block's panel, remembers it for that block, and approving sets the block to the video", async () => {
      let now: object = task();
      withVideos({
        [`POST ${TEAM}/video-work`]: () => ok(now, 201),
        [`GET ${TEAM}/tasks/t1`]: () => ok(now),
        [`POST ${TEAM}/tasks/t1/approve`]: () => {
          now = task({ status: "approved", draft: DRAFT });
          return ok(now);
        },
      });
      await inRouter();
      await ready();
      await block("v1", { "data-host": "youtube", "data-video": "abcDEF12345" });
      fireEvent.click(await screen.findByRole("button", { name: "Ask the Videographer" }));
      const asking = await screen.findByRole("dialog", { name: "Ask your Videographer" });
      fireEvent.click(await within(asking).findByRole("button", { name: "Add pictures" }));
      const library = (await screen.findAllByRole("dialog")).at(-1)!;
      fireEvent.click(await within(library).findByRole("checkbox", { name: "tote.jpg" }));
      fireEvent.click(within(library).getByRole("button", { name: /^Add 1 picture/ }));
      fireEvent.click(within(asking).getByRole("button", { name: "Ask the Videographer" }));
      expect(await within(asking).findByText(/^Your team is making it/)).toBeInTheDocument();
      fireEvent.keyDown(asking, { key: "Escape" });

      // The block says a video is on its way; another video block has asked for nothing.
      expect(await screen.findByText("Your team is making a video for this place.")).toBeInTheDocument();
      await block("v2");
      expect(await screen.findByRole("button", { name: "Ask the Videographer" })).toBeInTheDocument();
      expect(screen.queryByText("Your team is making a video for this place.")).not.toBeInTheDocument();
      await block("v1", { "data-host": "youtube", "data-video": "abcDEF12345" });
      expect(await screen.findByText("Your team is making a video for this place.")).toBeInTheDocument();
      // Kept for this canvas only: an element's name means nothing once the page is read again.
      expect(window.sessionStorage.length).toBe(0);

      now = task({ status: "in_review", draft: DRAFT });
      await act(() => queryClient.invalidateQueries({ queryKey: ["workspaces", "w1", "team"] }));
      fireEvent.click(await screen.findByRole("button", { name: "Review the video" }));
      const review = await screen.findByRole("dialog", { name: "Ask your Videographer" });
      expect(within(review).getByText("Approving puts this video here. Visitors see it once you publish the page.")).toBeInTheDocument();
      expect(canvas.asked.filter(([name]) => name === "setAttribute")).toEqual([]);
      fireEvent.click(await within(review).findByRole("button", { name: "Approve: Video" }));
      // The block shows the file, and the address it had is not kept beside it.
      await waitFor(() => expect(canvas.asked.filter(([name]) => name === "setAttribute")).toEqual([["setAttribute", "data-host", null], ["setAttribute", "data-video", null], ["setAttribute", "data-file", VIDEO]]));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByRole("button", { name: "Ask the Videographer" })).toBeInTheDocument();
    });

    it("with videos switched off the block's panel says so and offers no ask", async () => {
      withVideos({}, false);
      await inRouter();
      await ready();
      await block("v1");
      expect(await screen.findByText("Your team can't make videos yet.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument();
    });
  });
});
