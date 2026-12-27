import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { defaultSettings, essential, premiere, PREVIEW_SOURCE, valueAt, withValue } from "@orvistra/templates";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { SiteFill, StoreSite } from "../../shared/site.service";
import { EditorPage } from "./editor.page";
import { fillAssets, fillErrorKey, fillTotal, fillSchema, pictureOffer, proposedByGroup, videoOffer } from "./fill.schema";

const SITE = "/v1/workspaces/w1/store/site";
const FILL = `${SITE}/fill`;
const PREVIEW = "/v1/workspaces/w1/store/preview";
const DEFAULTS = defaultSettings(essential);

const site = (over: Partial<StoreSite> = {}): StoreSite =>
  ({
    template: "essential",
    version: essential.version,
    settings: DEFAULTS,
    facts: {
      name: "Test Business 1",
      offer: "Test bags",
      country: "EG",
      languages: ["en"],
      defaultLanguage: "en",
      logo: { main: null, dark: null },
      colors: { main: null, accent: null, background: null, text: null },
      fonts: { heading: null, body: null },
      channels: [],
    },
    pictures: {},
    canEdit: true,
    fontChoices: ["Cairo"],
    ...over,
  }) as StoreSite;
const run = (over: Partial<SiteFill> = {}): SiteFill => ({
  id: "00000000-0000-4000-8000-0000000000f1", template: "essential",
  status: "queued",
  group: null,
  error: null,
  filled: 0,
  picturesAsked: 0,
  pictures: 0,
  pictureError: null,
  videos: [],
  videoError: null,
  credits: 0,
  proposal: null,
  proposed: null,
  createdAt: "2027-01-19T10:00:00.000Z",
  finishedAt: null,
  ...over,
});
const written = {
  ...DEFAULTS,
  home: {
    ...DEFAULTS.home,
    hero: { ...DEFAULTS.home.hero, title: { en: "Bags that last", ar: "" } },
  },
} as StoreSite["settings"];

const page = () =>
  renderWithApp(
    <EditorPage
      workspaceId="w1"
      leftBytes={null}
      back={(label) => <a href="/website">{label}</a>}
    />,
  );
const preview = {
  [`GET ${PREVIEW}`]: () => ok({ url: `https://preview.stores.test/${"a".repeat(43)}` }),
};
const bodyOf = async (request: Request) => (await request.clone().json()) as object;

const PICTURE = "00000000-0000-4000-8000-0000000000a1";
const proposal = (over: Partial<SiteFill> = {}) =>
  run({
    status: "done",
    filled: 2,
    picturesAsked: 1,
    pictures: 1,
    credits: 9,
    proposal: "open",
    proposed: {
      "home.hero.title": { en: "Proposed title", ar: "" },
      "home.story.show": false,
      "home.hero.picture": PICTURE,
    },
    ...over,
  });
/** The preview's frame, with the settings the editor last sent it. */
async function sentToPreview() {
  const element = (await screen.findByTitle("Preview of your site")) as HTMLIFrameElement;
  const posted = vi.spyOn(element.contentWindow!, "postMessage");
  // The preview's page says it has loaded, as the real one does: it is sent what to show.
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { source: PREVIEW_SOURCE, type: "ready", page: "home", language: "en" },
      origin: "https://preview.stores.test",
      source: element.contentWindow,
    }),
  );
  return () =>
    (posted.mock.calls.at(-1)?.[0] as { settings: typeof DEFAULTS } | undefined)?.settings;
}

/** What a run may take, as the API answers it. */
const COST = { texts: 40, pictures: 120, videos: 900, photosMax: 4, picturePlaces: ["home.story.picture"], videoError: null };

describe("the fill action's rules", () => {
  it("lists what a proposal changes by section, in the template's order", () => {
    expect(proposedByGroup(essential, proposal().proposed!, "en")).toEqual([
      { group: "Home: opening", settings: expect.arrayContaining(["Picture"]) },
      { group: expect.any(String), settings: [expect.any(String)] },
    ]);
    expect(proposedByGroup(essential, {}, "ar")).toEqual([]);
  });

  it("lists what a run may make and where it goes: the empty places of the whole site, a section's own again", () => {
    const targets = { texts: 4, pictures: [{ path: "home.hero.picture" }, { path: "about.picture" }], videos: [{ path: "home.film.video" }] };
    const has = (path: string) => path === "about.picture";
    expect(fillAssets(premiere, targets, has, null, "en")).toEqual({ texts: 4, pictures: ["Home: the film, Picture"], videos: ["Home: the film, Film for a wide screen"] });
    expect(fillAssets(premiere, { ...targets, videos: [] }, () => true, "about", "en").pictures).toHaveLength(2);
  });

  it("adds up what the switches ask for, and says no total when a part is not known", () => {
    expect(fillTotal(COST, { pictures: true, videos: true })).toBe(1060);
    expect(fillTotal(COST, { pictures: false, videos: false })).toBe(40);
    expect(fillTotal({ ...COST, pictures: null }, { pictures: true, videos: false })).toBeNull();
  });

  it("takes a note of the API's length, and no longer", () => {
    expect(fillSchema.safeParse({ note: "", pictures: false, videos: false, videoPhotos: [] }).success).toBe(true);
    expect(fillSchema.safeParse({ note: "x".repeat(1000), pictures: true, videos: false, videoPhotos: [] }).success).toBe(true);
    expect(fillSchema.safeParse({ note: "x".repeat(1001), pictures: true, videos: false, videoPhotos: [] }).success).toBe(false);
  });

  it("offers the template's film where a place has none, and says why one was not asked for", () => {
    const slots = [{ path: "a" }, { path: "b" }];
    expect(videoOffer([], () => false, null)).toBeNull();
    expect(videoOffer(slots, (path) => path === "a", null)).toEqual({ on: true });
    expect(videoOffer(slots, () => true, null)).toBeNull();
    expect(videoOffer(slots, () => true, "film")).toEqual({ on: false });
    expect(fillErrorKey("photo_missing")).toBe("site.fill.error.photo_missing");
    expect(fillErrorKey("ai_video_closed")).toBe("error.ai_video_closed");
  });

  it("offers pictures where there is a place for one: the empty places of the whole site, a section's own again", () => {
    const slots = [{ path: "a" }, { path: "b" }];
    const has =
      (...paths: string[]) =>
      (path: string) =>
        paths.includes(path);
    expect(pictureOffer([], has(), null)).toBeNull();
    expect(pictureOffer(slots, has(), null)).toEqual({ on: true, replaces: false });
    expect(pictureOffer(slots, has("a"), null)).toEqual({ on: true, replaces: false });
    // Every place has the merchant's own picture: none is replaced for the whole site.
    expect(pictureOffer(slots, has("a", "b"), null)).toBeNull();
    // One section: offered either way, and chosen only when its place is empty.
    expect(pictureOffer([{ path: "a" }], has(), "hero")).toEqual({ on: true, replaces: false });
    expect(pictureOffer([{ path: "a" }], has("a"), "hero")).toEqual({ on: false, replaces: true });
    expect(pictureOffer([], has(), "look")).toBeNull();
  });

  it("has words for every way a run ends with nothing written", () => {
    expect(fillErrorKey("ai_media_closed")).toBe("error.ai_media_closed");
    expect(fillErrorKey("nothing_usable")).toBe("site.fill.error.nothing_usable");
    expect(fillErrorKey("credits_exhausted")).toBe("error.credits_exhausted");
    expect(fillErrorKey("brief_incomplete")).toBe("error.brief_incomplete");
    expect(fillErrorKey("failed")).toBe("site.fill.error.failed");
    // A key this page does not know yet, or none.
    expect(fillErrorKey("something_new" as never)).toBe("site.fill.error.failed");
    expect(fillErrorKey(null)).toBe("site.fill.error.failed");
  });
});

describe("the fill action in the editor", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("asks after saving what was typed, locks the form while the run goes, then shows what it wrote and what it took", async () => {
    let latest: SiteFill | null = null;
    let saved = DEFAULTS as StoreSite["settings"];
    const requests = mockApi({
      ...preview,
      [`GET ${SITE}`]: () => ok(site({ settings: saved })),
      [`PATCH ${SITE}`]: () => ok(site()),
      [`GET ${FILL}/cost`]: () => ok(COST),
      [`GET ${FILL}`]: () => ok({ latest }),
      [`POST ${FILL}`]: () => {
        latest = run();
        return ok(latest, 201);
      },
    });
    page();
    const form = await screen.findByRole("form", { name: "Your site's settings" });
    fireEvent.click(within(form).getByRole("button", { name: "Header and footer" }));
    fireEvent.change(screen.getByLabelText("A line in the footer"), {
      target: { value: "Typed just before" },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Draft my site" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Have your Web designer draft your site?",
    });
    expect(within(dialog).getByText(/Everything on this list uses AI credits/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Anything to tell your team? (optional)"), {
      target: { value: " Warm and short " },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Draft" }));

    await waitFor(() => expect(requests.some((request) => request.method === "POST")).toBe(true), {
      timeout: 3000,
    });
    // What was typed was saved first, so the run reads the site as the person sees it.
    const order = requests
      .filter((request) => request.method !== "GET")
      .map((request) => request.method);
    expect(order).toEqual(["PATCH", "POST"]);
    expect(await bodyOf(requests.find((request) => request.method === "POST")!)).toEqual({
      template: "essential",
      version: essential.version,
      pictures: true,
      note: "Warm and short",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Going: said over the form, which takes nothing meanwhile, and no second run is offered.
    expect(
      await screen.findByText(
        "Your Web designer is drafting your site. This takes a minute or two, longer with pictures.",
      ),
    ).toBeInTheDocument();
    expect(
      within(form).getByRole("button", { name: "All settings" }).closest("[inert]"),
    ).not.toBeNull();
    expect(screen.getByRole("button", { name: "Draft my site" })).toBeDisabled();

    // The worker ends it: the editor starts again from what was written.
    saved = written;
    latest = run({
      status: "done",
      filled: 7,
      credits: 12,
      finishedAt: "2027-01-19T10:01:00.000Z",
    });
    expect(
      await screen.findByText(
        "Your Web designer drafted your site. Read it and change what is not right. Texts and layout choices written: 7. Credits used: 12.",
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        requests.filter(
          (request) => request.method === "GET" && new URL(request.url).pathname === SITE,
        ),
      ).toHaveLength(2),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Home: opening" }));
    expect(screen.getByLabelText("Title")).toHaveValue("Bags that last");
    expect(
      screen.queryByText(
        "Your Web designer is drafting your site. This takes a minute or two, longer with pictures.",
      ),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draft again" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(screen.queryByText(/drafted your site/)).not.toBeInTheDocument();
  }, 15_000);

  it("writes one group again, named in the dialog, and only where a group has texts to write", async () => {
    const requests = mockApi({
      ...preview,
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${FILL}/cost`]: () => ok(COST),
      [`GET ${FILL}`]: () => ok({ latest: null }),
      [`POST ${FILL}`]: () => ok(run({ group: "hero" }), 201),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Policies" }));
    expect(
      screen.queryByRole("button", { name: "Draft this section again" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Home: opening" }));
    fireEvent.click(await screen.findByRole("button", { name: "Draft this section again" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Have “Home: opening” drafted again?",
    });
    // It cannot be sent with a note the API would refuse.
    fireEvent.change(within(dialog).getByLabelText("Anything to tell your team? (optional)"), {
      target: { value: "x".repeat(1001) },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Draft" }));
    expect(
      await within(dialog).findByText("Keep this under 1,000 characters."),
    ).toBeInTheDocument();
    expect(requests.some((request) => request.method === "POST")).toBe(false);
    fireEvent.change(within(dialog).getByLabelText("Anything to tell your team? (optional)"), {
      target: { value: "" },
    });
    // The button shows its work for a moment, even when the form answered at once.
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Draft" })).toBeEnabled(),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Draft" }));
    await waitFor(() => expect(requests.some((request) => request.method === "POST")).toBe(true));
    expect(await bodyOf(requests.find((request) => request.method === "POST")!)).toEqual({
      template: "essential",
      version: essential.version,
      pictures: true,
      group: "hero",
    });
  });

  it("asks the Videographer for the template's film, says it was asked, and its place in the editor waits for it", async () => {
    let latest: SiteFill | null = null;
    const own = { template: "premiere", version: premiere.version, settings: defaultSettings(premiere) } as Partial<StoreSite>;
    const requests = mockApi({
      ...preview,
      "GET /v1/flags": () => ok({ agents: true, ai_video: true }),
      [`GET ${SITE}`]: () => ok(site(own)),
      [`GET ${FILL}/cost`]: () => ok(COST),
      [`GET ${FILL}`]: () => ok({ latest }),
      [`POST ${FILL}`]: () => {
        latest = run();
        return ok(latest, 201);
      },
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Draft my site" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByRole("switch", { name: "Ask your Videographer for the film" })).toBeChecked();
    expect(within(dialog).getByText(/made from the photos of your first product/)).toBeInTheDocument();
    // What may be made is listed before it is asked for, with a warning, and follows the switches.
    expect(within(dialog).getByText("New films: 2, from the photos of your first product")).toBeInTheDocument();
    expect(within(dialog).getByText("Home: the film, Film for a phone")).toBeInTheDocument();
    expect(within(dialog).getByText(/the films use the most by far/)).toBeInTheDocument();
    const film = within(dialog).getByRole("switch", { name: "Ask your Videographer for the film" });
    expect(await within(dialog).findByText("up to 900 credits")).toBeInTheDocument();
    expect(within(dialog).getByText(/^Expected cost/)).toBeInTheDocument();
    fireEvent.click(film);
    expect(within(dialog).queryByText("up to 900 credits")).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/New films/)).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Everything on this list uses AI credits, and credits used/)).toBeInTheDocument();
    fireEvent.click(film);
    fireEvent.click(within(dialog).getByRole("button", { name: "Draft" }));
    await waitFor(() => expect(requests.some((request) => request.method === "POST")).toBe(true));
    expect(await bodyOf(requests.find((request) => request.method === "POST")!)).toMatchObject({ template: "premiere", videos: true });

    await screen.findByText(/Your Web designer is drafting your site/);
    latest = run({ status: "done", filled: 3, videos: [{ path: "home.film.video", taskId: "t1" }] });
    expect(await screen.findByText(/Films from your Videographer: 1\./, {}, { timeout: 5000 })).toBeInTheDocument();
  }, 15_000);

  it("takes a film into the open form once it went in its place by itself, and keeps what is being typed", async () => {
    const FILM = "00000000-0000-4000-8000-0000000000b1";
    const settings = defaultSettings(premiere) as StoreSite["settings"];
    let arrived = false;
    const own = () =>
      ({ template: "premiere", version: premiere.version, settings: arrived ? withValue(settings, "home.film.video", FILM) : settings }) as Partial<StoreSite>;
    mockApi({
      ...preview,
      [`GET ${SITE}`]: () => ok(site(own())),
      [`PATCH ${SITE}`]: () => ok(site(own())),
      [`GET ${FILL}`]: () => ok({ latest: run({ status: "done", filled: 3, videos: arrived ? [] : [{ path: "home.film.video", taskId: "t1" }] }) }),
    });
    page();
    const sent = await sentToPreview();
    const film = () => valueAt(sent() ?? {}, "home.film.video");
    expect(film()).toBeNull();
    const form = screen.getByTitle("Preview of your site");
    arrived = true;
    // Asked again every 10 seconds while a film is on its way.
    await waitFor(() => expect(film()).toBe(FILM), { timeout: 13_000 });
    // The editor did not start again.
    expect(screen.getByTitle("Preview of your site")).toBe(form);
  }, 20_000);

  it("drafts again once the site was drafted, saying what is made anew and what is kept", async () => {
    const requests = mockApi({
      ...preview,
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${FILL}/cost`]: () => ok(COST),
      [`GET ${FILL}`]: () => ok({ latest: run({ status: "done", filled: 3 }) }),
      [`POST ${FILL}`]: () => ok(run(), 201),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Draft again" }));
    const dialog = await screen.findByRole("dialog", { name: "Have your team make a new draft?" });
    expect(within(dialog).getByText(/Pictures you uploaded are kept/)).toBeInTheDocument();
    expect(await within(dialog).findByText("up to 120 credits")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Draft" }));
    await waitFor(() => expect(requests.some((request) => request.method === "POST")).toBe(true));
    expect(await bodyOf(requests.find((request) => request.method === "POST")!)).toMatchObject({ fresh: true, pictures: true });
  });

  it("asks for photos of the product where the store shows none, and says the film is left out without one", async () => {
    mockApi({
      ...preview,
      "GET /v1/flags": () => ok({ agents: true, ai_video: true }),
      [`GET ${SITE}`]: () => ok(site({ template: "premiere", version: premiere.version, settings: defaultSettings(premiere) } as Partial<StoreSite>)),
      [`GET ${FILL}/cost`]: () => ok({ ...COST, videos: null, videoError: "photo_missing" }),
      [`GET ${FILL}`]: () => ok({ latest: null }),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Draft my site" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByRole("region", { name: "Photos of your product" })).toBeInTheDocument();
    expect(within(dialog).getByText(/pick what the film is made from: up to 4/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Without one, the film is left out/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("switch", { name: "Ask your Videographer for the film" }));
    // No film: a photo is kept in its place, as it is.
    expect(within(dialog).getByText(/the page opens on a still photo of your product instead/)).toBeInTheDocument();
    expect(within(dialog).getByText(/the first photo is what the page opens on/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/Without one, the film is left out/)).not.toBeInTheDocument();
  });

  it("asks the Designer for pictures only when chosen, and says how many were made and why fewer", async () => {
    let latest: SiteFill | null = null;
    const photo = "00000000-0000-4000-8000-0000000000a1";
    const withPhotos = {
      ...DEFAULTS,
      home: {
        ...DEFAULTS.home,
        hero: { ...DEFAULTS.home.hero, picture: photo },
        story: { ...DEFAULTS.home.story, picture: photo },
      },
    } as StoreSite["settings"];
    const requests = mockApi({
      ...preview,
      [`GET ${SITE}`]: () =>
        ok(site({ settings: withPhotos, pictures: { [photo]: { width: 800, height: 600 } } })),
      [`GET ${FILL}/cost`]: () => ok(COST),
      [`GET ${FILL}`]: () => ok({ latest }),
      [`POST ${FILL}`]: () => {
        latest = run();
        return ok(latest, 201);
      },
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Draft my site" }));
    const dialog = await screen.findByRole("dialog");
    // One place is still empty (the About page's): offered, on, and the merchant's own are kept.
    const pictures = within(dialog).getByRole("switch", { name: "Ask your Designer for pictures" });
    expect(pictures).toBeChecked();
    expect(
      within(dialog).getByText(/Only where there is no picture yet: yours are kept\./),
    ).toBeInTheDocument();
    fireEvent.click(pictures);
    fireEvent.click(within(dialog).getByRole("button", { name: "Draft" }));
    await waitFor(() => expect(requests.some((request) => request.method === "POST")).toBe(true));
    expect(await bodyOf(requests.find((request) => request.method === "POST")!)).toEqual({
      template: "essential",
      version: essential.version,
      pictures: false,
    });

    // A run that made one picture of two, the other refused for credits.
    latest = run({
      status: "done",
      filled: 5,
      picturesAsked: 2,
      pictures: 1,
      pictureError: "credits_exhausted",
      credits: 140,
      finishedAt: "2027-01-19T10:02:00.000Z",
    });
    expect(
      await screen.findByText(
        /Texts and layout choices written: 5\. Pictures made by your Designer: 1 of 2\. There aren't enough AI credits left for this\..* Credits used: 140\./,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    // A section that has its picture: a new one is offered, not chosen, and said to replace it.
    fireEvent.click(await screen.findByRole("button", { name: "Home: opening" }));
    fireEvent.click(await screen.findByRole("button", { name: "Draft this section again" }));
    const again = await screen.findByRole("dialog", {
      name: "Have “Home: opening” drafted again?",
    });
    expect(
      within(again).getByRole("switch", { name: "Ask your Designer for pictures" }),
    ).not.toBeChecked();
    expect(
      within(again).getByText(/A new picture for this section, in place of the one there now\./),
    ).toBeInTheDocument();
  }, 15_000);

  it("keeps a refusal in the dialog, in words, and what was typed", async () => {
    mockApi({
      ...preview,
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${FILL}/cost`]: () => ok(COST),
      [`GET ${FILL}`]: () => ok({ latest: null }),
      [`POST ${FILL}`]: () => apiError(409, "site_proposal_open"),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Draft my site" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Anything to tell your team? (optional)"), {
      target: { value: "Shorter" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Draft" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "A proposal for your site is waiting. Approve or discard it first.",
    );
    expect(within(dialog).getByLabelText("Anything to tell your team? (optional)")).toHaveValue(
      "Shorter",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(
      screen.queryByText(
        "Your Web designer is drafting your site. This takes a minute or two, longer with pictures.",
      ),
    ).not.toBeInTheDocument();
  });

  it("is locked when opened while a run goes, says why a run wrote nothing, and tells of no run that ended before", async () => {
    let latest: SiteFill = run({ status: "working" });
    const requests = mockApi({
      ...preview,
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${FILL}/cost`]: () => ok(COST),
      [`GET ${FILL}`]: () => ok({ latest }),
    });
    const { unmount } = page();
    expect(
      await screen.findByText(
        "Your Web designer is drafting your site. This takes a minute or two, longer with pictures.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draft my site" })).toBeDisabled();
    latest = run({
      status: "failed",
      error: "credits_exhausted",
      finishedAt: "2027-01-19T10:01:00.000Z",
    });
    expect(
      await screen.findByText(
        /Your Web designer couldn't draft your site\. There aren't enough AI credits left for this\./,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    // Nothing was written: the editor is as it was, and the site was not read again.
    expect(
      requests.filter(
        (request) => request.method === "GET" && new URL(request.url).pathname === SITE,
      ),
    ).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Draft my site" })).toBeEnabled();
    unmount();

    // Opened later: that run is history.
    page();
    expect(await screen.findByRole("button", { name: "Draft my site" })).toBeEnabled();
    expect(screen.queryByText(/couldn't draft/)).not.toBeInTheDocument();
  }, 15_000);

  it("offers a member nothing, and reads in Arabic", async () => {
    mockApi({
      ...preview,
      [`GET ${SITE}`]: () => ok(site({ canEdit: false })),
      [`GET ${FILL}/cost`]: () => ok(COST),
      [`GET ${FILL}`]: () => ok({ latest: null }),
    });
    const { unmount } = page();
    await screen.findByText(
      "The account's owner and admins edit the site. This is how it looks now.",
    );
    expect(screen.queryByRole("button", { name: "Draft my site" })).not.toBeInTheDocument();
    unmount();

    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({
      ...preview,
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${FILL}/cost`]: () => ok(COST),
      [`GET ${FILL}`]: () => ok({ latest: run({ status: "working" }) }),
    });
    page();
    expect(
      await screen.findByText(
        "مصمم الموقع بيكتب مسودة موقعك. هياخد دقيقة أو اتنين، وأكتر لو فيه صور.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "اكتب مسودة موقعي" })).toBeDisabled();
  });

  describe("a proposal on a public store", () => {
    it("shows it in the preview and not in the form, locks the form, and can show the store as it is", async () => {
      const requests = mockApi({
        ...preview,
        [`GET ${SITE}`]: () => ok(site({ pictures: { [PICTURE]: { width: 1024, height: 768 } } })),
        [`GET ${FILL}/cost`]: () => ok(COST),
        [`GET ${FILL}`]: () => ok({ latest: proposal() }),
      });
      page();
      const sent = await sentToPreview();
      expect(
        await screen.findByText("Your Web designer proposes changes to your site."),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          /Your store shows none of it until you approve\. The preview shows your site with the proposal\./,
        ),
      ).toHaveTextContent("Pictures made by your Designer: 1 of 1. Credits used: 9.");
      expect(screen.getByText(/^Home: opening: /)).toHaveTextContent("Picture");
      await waitFor(() =>
        expect(sent()?.home.hero).toMatchObject({
          title: { en: "Proposed title", ar: "" },
          picture: PICTURE,
        }),
      );
      expect(sent()?.home.story.show).toBe(false);

      // Nothing is typed under it, and no other run is asked for.
      expect(
        screen.getByText("Approve or discard the proposal to edit your site again."),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Draft my site" })).toBeDisabled();

      fireEvent.click(screen.getByRole("button", { name: "Show my store as it is" }));
      await waitFor(() =>
        expect(sent()?.home.hero).toMatchObject({ title: DEFAULTS.home.hero.title, picture: null }),
      );
      expect(screen.getByText(/The preview shows your store as it is now\./)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Show the proposal" }));
      await waitFor(() =>
        expect(sent()?.home.hero.title).toEqual({ en: "Proposed title", ar: "" }),
      );
      // Looking saves nothing.
      expect(requests.filter((request) => request.method !== "GET")).toEqual([]);
    });

    it("approves it: the site is read again with what was applied, and the page says so", async () => {
      let approved = false;
      const requests = mockApi({
        ...preview,
        [`GET ${SITE}`]: () => ok(site(approved ? { settings: written } : {})),
        [`GET ${FILL}/cost`]: () => ok(COST),
        [`GET ${FILL}`]: () => ok({ latest: proposal() }),
        [`POST ${FILL}/${proposal().id}/approve`]: () => {
          approved = true;
          return ok(proposal({ proposal: "applied", proposed: null }));
        },
      });
      page();
      fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
      expect(
        await screen.findByText("Approved. Your store shows the changes now."),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Your Web designer proposes changes to your site."),
      ).not.toBeInTheDocument();
      expect(requests.filter((request) => request.method === "POST")).toHaveLength(1);
      fireEvent.click(await screen.findByRole("button", { name: "Home: opening" }));
      expect(await screen.findByLabelText("Title")).toHaveValue("Bags that last");
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
      await waitFor(() =>
        expect(
          screen.queryByText("Approved. Your store shows the changes now."),
        ).not.toBeInTheDocument(),
      );
      expect(screen.getByRole("button", { name: "Draft again" })).toBeEnabled();
    });

    it("discards it, and says why when deciding fails", async () => {
      let gone = false;
      mockApi({
        ...preview,
        [`GET ${SITE}`]: () => ok(site()),
        [`GET ${FILL}/cost`]: () => ok(COST),
        [`GET ${FILL}`]: () => ok({ latest: proposal() }),
        [`POST ${FILL}/${proposal().id}/approve`]: () => apiError(409, "site_out_of_date"),
        [`POST ${FILL}/${proposal().id}/discard`]: () => {
          gone = true;
          return ok(proposal({ proposal: "discarded", proposed: null }));
        },
      });
      page();
      fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work.");
      // Still there to discard.
      await waitFor(() => expect(screen.getByRole("button", { name: "Discard" })).toBeEnabled());
      fireEvent.click(screen.getByRole("button", { name: "Discard" }));
      expect(await screen.findByText("Discarded. Your store is as it was.")).toBeInTheDocument();
      expect(gone).toBe(true);
      expect(
        screen.queryByText("Approve or discard the proposal to edit your site again."),
      ).not.toBeInTheDocument();
    });

    it("is read by a member who cannot decide: no buttons, in Arabic too", async () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
      mockApi({
        ...preview,
        [`GET ${SITE}`]: () => ok(site({ canEdit: false })),
        [`GET ${FILL}/cost`]: () => ok(COST),
        [`GET ${FILL}`]: () => ok({ latest: proposal() }),
      });
      page();
      await screen.findByTitle("معاينة موقعك");
      expect(screen.queryByRole("button", { name: "وافق" })).not.toBeInTheDocument();
      expect(document.documentElement).toHaveAttribute("dir", "rtl");
    });

    it("says it in Arabic to those who decide", async () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
      mockApi({
        ...preview,
        [`GET ${SITE}`]: () => ok(site()),
        [`GET ${FILL}/cost`]: () => ok(COST),
        [`GET ${FILL}`]: () => ok({ latest: proposal() }),
      });
      page();
      expect(await screen.findByText("مصمم الموقع بيقترح تغييرات على موقعك.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "وافق" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "تجاهل" })).toBeInTheDocument();
    });
  });
});
