import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { defaultSettings, essential, PREVIEW_SOURCE } from "@orvistra/templates";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { apiError, mockApi, ok, renderWithApp, renderWithRouter } from "@/test/render";
import { storeKey } from "../../shared/site-queries";
import type { StoreSite } from "../../shared/site.service";
import { EditorPage } from "./editor.page";
import { partsOf } from "./editor.schema";

const SITE = "/v1/workspaces/w1/store/site";
const PREVIEW = "/v1/workspaces/w1/store/preview";
const FILL = "/v1/workspaces/w1/store/site/fill";
/** The API's answers, with no run of the fill action unless the test says otherwise. */
const mock = (handlers: Parameters<typeof mockApi>[0]) =>
  mockApi({ [`GET ${FILL}`]: () => ok({ latest: null }), ...handlers });
const PREVIEW_URL = `https://preview.stores.test/${"a".repeat(43)}`;
const ORIGIN = "https://preview.stores.test";

const DEFAULTS = defaultSettings(essential);
/** The defaults with no highlights, for the list's tests. */
const NO_HIGHLIGHTS = {
  ...DEFAULTS,
  home: { ...DEFAULTS.home, highlights: { ...DEFAULTS.home.highlights, items: [] } },
} as StoreSite["settings"];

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
    fontChoices: ["Cairo", "Inter"],
    ...over,
  }) as StoreSite;

const page = () =>
  renderWithApp(
    <EditorPage
      workspaceId="w1"
      leftBytes={null}
      back={(label) => <a href="/website">{label}</a>}
    />,
  );

/** The preview's frame, with what the editor sent it. */
async function frame(title = "Preview of your site") {
  const element = (await screen.findByTitle(title)) as HTMLIFrameElement;
  const posted = vi.spyOn(element.contentWindow!, "postMessage");
  return {
    element,
    posted,
    last: () =>
      posted.mock.calls.at(-1)?.[0] as { type: string; settings: typeof DEFAULTS; page?: string },
  };
}

/** Holds a reply until the test lets it go. */
function held<T>() {
  let release!: (value: T) => void;
  const reply = new Promise<T>((resolve) => (release = resolve));
  return { reply, release };
}

describe("EditorPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then the settings in groups beside the store's own page", async () => {
    mock({ [`GET ${SITE}`]: () => ok(site()), [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }) });
    page();
    expect(screen.getByRole("status")).toHaveTextContent("Loading your site…");

    const groups = await screen.findByRole("form", { name: "Your site's settings" });
    expect(
      within(groups)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(partsOf(essential).flatMap((part) => part.groups.map((group) => group.label.en)));
    expect(
      within(groups)
        .getAllByRole("heading")
        .map((heading) => heading.textContent),
    ).toEqual(["Home page", "The whole site", "Other pages"]);
    // One group shown at a time, none before the person chooses; and nothing to press to save.
    expect(within(groups).queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save/i })).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Every change is saved as you make it. A published store shows it within seconds.",
      ),
    ).toBeInTheDocument();
    const { element } = await frame();
    expect(element).toHaveAttribute("src", PREVIEW_URL);
    // One language: nothing to switch.
    expect(screen.queryByRole("tablist", { name: "Text language" })).not.toBeInTheDocument();
  });

  it("shows one group alone, and goes back to the list with the keyboard where it was", async () => {
    mock({ [`GET ${SITE}`]: () => ok(site()), [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }) });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Header and footer" }));
    expect(screen.getByRole("heading", { name: "Header and footer" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Home: opening" })).not.toBeInTheDocument();
    const back = screen.getByRole("button", { name: "All settings" });
    expect(back).toHaveFocus();
    fireEvent.click(back);
    expect(screen.queryByLabelText("A line in the footer")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Header and footer" })).toHaveFocus();
  });

  it("hides the settings to look at the store alone, and shows them again as they were", async () => {
    mock({ [`GET ${SITE}`]: () => ok(site()), [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }) });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Home: opening" }));
    const { element } = await frame();
    const hide = screen.getByRole("button", { name: "Hide the settings" });
    expect(hide).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(hide);
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    // The same frame: hiding the settings loads nothing again.
    expect(screen.getByTitle("Preview of your site")).toBe(element);
    fireEvent.click(screen.getByRole("button", { name: "Show the settings" }));
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
  });

  it("says why when the site cannot be read, and tries again", async () => {
    let fails = true;
    mock({
      [`GET ${SITE}`]: () => (fails ? apiError(500, "internal_error") : ok(site())),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
    });
    page();
    // A server error is read once more before it is shown.
    expect(
      await screen.findByText(/We couldn't load your site\./, {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    fails = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("form", { name: "Your site's settings" })).toBeInTheDocument();
  });

  it("sends the person to choose an address when the store has none", async () => {
    mock({
      [`GET ${SITE}`]: () => apiError(409, "store_not_set_up"),
      [`GET ${PREVIEW}`]: () => apiError(409, "store_not_set_up"),
    });
    page();
    expect(
      await screen.findByText("Choose your store's address first. Then you can edit its site."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your website" })).toHaveAttribute(
      "href",
      "/website",
    );
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("shows a member the site and no settings", async () => {
    mock({
      [`GET ${SITE}`]: () => ok(site({ canEdit: false })),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
    });
    page();
    expect(
      await screen.findByText(
        "The account's owner and admins edit the site. This is how it looks now.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect((await frame()).element).toHaveAttribute("src", PREVIEW_URL);
  });

  it("keeps the settings usable when the preview's link cannot be read", async () => {
    mock({
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${PREVIEW}`]: () => apiError(500, "internal_error"),
    });
    page();
    expect(
      await screen.findByText(
        "We couldn't get the preview. You can still edit; your changes are saved.",
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Home: opening" }));
    expect(screen.getByLabelText("Title")).toBeEnabled();
  });

  it("asks for a reload when the site's template is newer than this page", async () => {
    mock({
      [`GET ${SITE}`]: () => ok(site({ version: essential.version + 1 })),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
    });
    page();
    expect(
      await screen.findByText(
        "Your site changed since this page was opened. Reload it to keep editing.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });

  it("draws a change in the preview before the API has answered, and saves only what changed", async () => {
    const save = held<void>();
    const requests = mock({
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      [`PATCH ${SITE}`]: async (request) => {
        const body = (await request.json()) as { changes: Record<string, unknown> };
        await save.reply;
        return ok(
          site({
            settings: {
              ...DEFAULTS,
              home: {
                ...DEFAULTS.home,
                hero: {
                  ...DEFAULTS.home.hero,
                  ...(body.changes["home.hero.title"]
                    ? { title: body.changes["home.hero.title"] }
                    : {}),
                },
              },
            } as StoreSite["settings"],
          }),
        );
      },
    });
    page();
    // The store as the website page last read it.
    queryClient.setQueryData(storeKey("w1"), {
      publish: { allowed: false, refusal: "policies_missing" },
    });
    const preview = await frame();
    fireEvent.click(await screen.findByRole("button", { name: "Home: opening" }));
    // Opening a group takes the preview to the page it is about.
    expect(preview.last()).toMatchObject({ source: "orvistra-editor", type: "show", page: "home" });

    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Bags that last" } });
    // At once, to the preview's own origin and nowhere else; nothing has been sent to the API yet.
    expect(preview.last()).toMatchObject({
      type: "settings",
      template: "essential",
      version: essential.version,
    });
    expect(preview.last().settings.home.hero.title).toEqual({ en: "Bags that last", ar: "" });
    expect(preview.posted.mock.calls.every((call) => (call[1] as unknown) === ORIGIN)).toBe(true);
    expect(requests.some((request) => request.method === "PATCH")).toBe(false);

    await waitFor(() => expect(requests.some((request) => request.method === "PATCH")).toBe(true), {
      timeout: 3000,
    });
    const sent = (await requests
      .find((request) => request.method === "PATCH")!
      .clone()
      .json()) as object;
    expect(sent).toEqual({
      template: "essential",
      version: essential.version,
      changes: { "home.hero.title": { en: "Bags that last", ar: "" } },
    });
    // Typed while the save runs: shown at once, and sent after the answer, alone.
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Bags that last longer" },
    });
    expect(preview.last().settings.home.hero.title.en).toBe("Bags that last longer");
    expect(requests.filter((request) => request.method === "PATCH")).toHaveLength(1);
    save.release();
    await waitFor(
      () => expect(requests.filter((request) => request.method === "PATCH")).toHaveLength(2),
      { timeout: 3000 },
    );
    expect(
      (
        (await requests
          .filter((request) => request.method === "PATCH")[1]!
          .clone()
          .json()) as { changes: object }
      ).changes,
    ).toEqual({ "home.hero.title": { en: "Bags that last longer", ar: "" } });
    // What the website page says about publishing is read again when it is next opened: it can turn on what was saved.
    expect(queryClient.getQueryState(storeKey("w1"))?.isInvalidated).toBe(true);
    // Saving said nothing, and what was typed is still there.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Bags that last longer");
  });

  it("takes a video the team made for a video setting: saved as its id, and told to the preview once it is the store's", async () => {
    const VIDEO = "00000000-0000-4000-8000-0000000000a1";
    const facts = { width: 720, height: 1280, durationMs: 10_000, sound: false, poster: { width: 270, height: 480 } };
    const clip = { id: VIDEO, kind: "generated_video", name: "Tote in the rain", description: null, mimeType: "video/mp4", sizeBytes: 1024, width: 720, height: 1280, durationMs: 10_000, hasThumbnail: true, createdAt: "2026-12-20T10:00:00.000Z", expiresAt: null, uploadedByName: null };
    const requests = mock({
      [`GET ${SITE}`]: () => ok(site({ videos: {} })),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      "GET /v1/workspaces/w1/files": () => ok({ items: [clip], total: 1, page: 1, pageSize: 24, workspaceBytes: 0, canManage: true }),
      [`PATCH ${SITE}`]: () => ok(site({ videos: { [VIDEO]: facts } })),
    });
    await renderWithRouter(<EditorPage workspaceId="w1" leftBytes={null} back={(label) => <a href="/website">{label}</a>} />);
    const preview = await frame();
    fireEvent.click(await screen.findByRole("button", { name: "Home: opening" }));
    fireEvent.click(await screen.findByRole("button", { name: "Tote in the rain, 0:10" }));

    // Saved at once, as the file's id and nothing else.
    await waitFor(() => expect(requests.some((request) => request.method === "PATCH")).toBe(true));
    const sent = (await requests.find((request) => request.method === "PATCH")!.json()) as { changes: Record<string, unknown> };
    expect(sent.changes).toEqual({ "home.hero.video": VIDEO });
    // The preview is told what the video is once the API has said it is the store's.
    await waitFor(() => expect((preview.last() as unknown as { videos: object }).videos).toEqual({ [VIDEO]: facts }));
    expect((preview.last().settings.home.hero as { video: string }).video).toBe(VIDEO);
  });

  it("sends the settings to a page of the preview when it says it is ready, and to no other window", async () => {
    mock({ [`GET ${SITE}`]: () => ok(site()), [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }) });
    page();
    const preview = await frame();
    await screen.findByRole("form", { name: "Your site's settings" });
    const ready = { source: PREVIEW_SOURCE, type: "ready", page: "home", language: "en" };
    // From another origin, or from another window: not the preview.
    window.dispatchEvent(
      new MessageEvent("message", {
        data: ready,
        origin: "https://elsewhere.test",
        source: preview.element.contentWindow,
      }),
    );
    window.dispatchEvent(
      new MessageEvent("message", { data: ready, origin: ORIGIN, source: window }),
    );
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "ready" },
        origin: ORIGIN,
        source: preview.element.contentWindow,
      }),
    );
    expect(preview.posted).not.toHaveBeenCalled();
    window.dispatchEvent(
      new MessageEvent("message", {
        data: ready,
        origin: ORIGIN,
        source: preview.element.contentWindow,
      }),
    );
    expect(preview.last()).toMatchObject({ type: "settings", settings: DEFAULTS });
  });

  it("offers every page the preview says it has, sends it there, and opens the group that edits it", async () => {
    mock({ [`GET ${SITE}`]: () => ok(site()), [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }) });
    page();
    const preview = await frame();
    await screen.findByRole("form", { name: "Your site's settings" });
    // No switcher before the preview says which pages it has.
    expect(screen.queryByRole("combobox", { name: "Page shown" })).not.toBeInTheDocument();
    const ready = (page: string) =>
      window.dispatchEvent(
        new MessageEvent("message", {
          data: {
            source: PREVIEW_SOURCE,
            type: "ready",
            page,
            language: "en",
            places: ["home", "about", "contact", "products", "cart", "notFound"],
          },
          origin: ORIGIN,
          source: preview.element.contentWindow,
        }),
      );
    ready("cart");
    const picker = await screen.findByRole("combobox", { name: "Page shown" });
    expect(picker).toHaveTextContent("Cart");
    fireEvent.click(picker);
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Home page",
      "About page",
      "Contact page",
      "All products",
      "Cart",
      "Page not found",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "Page not found" }));
    expect(preview.last()).toEqual({ source: "orvistra-editor", type: "show", page: "notFound" });
    // The group whose settings show there opens.
    expect(await screen.findByLabelText("Text")).toBeInTheDocument();
    // A page with no place of its own (a custom page) is "Another page".
    ready("custom");
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Page shown" })).toHaveTextContent(
        "Another page",
      ),
    );
  });

  it("marks a value the template does not take, keeps it out of the preview and the save, and counts it on its group", async () => {
    const requests = mock({
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      [`PATCH ${SITE}`]: () => ok(site()),
    });
    page();
    const preview = await frame();
    fireEvent.click(await screen.findByRole("button", { name: "Home: opening" }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "x".repeat(81) } });
    expect(await screen.findByText("This is too long.")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("1 to fix")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All settings" }));
    expect(
      within(screen.getByRole("button", { name: /Home: opening/ })).getByText("1 to fix"),
    ).toBeInTheDocument();
    // The preview keeps the last value that was fine.
    expect(preview.last().settings.home.hero.title).toEqual(DEFAULTS.home.hero.title);
    await new Promise((resolve) => setTimeout(resolve, 800));
    expect(requests.some((request) => request.method === "PATCH")).toBe(false);
  });

  it("puts what the API refuses under its field, and says when a save fails with a way to try again", async () => {
    let reply: "refused" | "down" | "fine" = "refused";
    const requests = mock({
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      [`PATCH ${SITE}`]: () =>
        reply === "refused"
          ? {
              status: 400,
              body: {
                errorCode: "validation_failed",
                message: "refused",
                requestId: "test-request-1",
                details: [{ field: "footer.note", rule: "invalid" }],
              },
            }
          : reply === "down"
            ? apiError(503, "service_unavailable")
            : ok(site()),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Header and footer" }));
    const note = screen.getByLabelText("A line in the footer");
    fireEvent.change(note, { target: { value: "Refused by the API" } });
    expect(await screen.findByText("Check this.", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(note).toHaveValue("Refused by the API");
    // The refused value is not sent again as it is.
    await new Promise((resolve) => setTimeout(resolve, 800));
    expect(requests.filter((request) => request.method === "PATCH")).toHaveLength(1);

    reply = "down";
    fireEvent.change(note, { target: { value: "Made by hand" } });
    const alert = await screen.findByRole("alert", {}, { timeout: 3000 });
    expect(alert).toHaveTextContent("We couldn't save your last changes. They are still here.");
    expect(note).toHaveValue("Made by hand");
    reply = "fine";
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(
      (
        (await requests
          .filter((request) => request.method === "PATCH")
          .at(-1)!
          .clone()
          .json()) as { changes: object }
      ).changes,
    ).toEqual({ "footer.note": { en: "Made by hand", ar: "" } });
  });

  it("stops and asks for a reload when the site changed under the editor", async () => {
    const requests = mock({
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      [`PATCH ${SITE}`]: () => apiError(409, "site_out_of_date"),
    });
    const { unmount } = page();
    fireEvent.click(await screen.findByRole("button", { name: "Header and footer" }));
    fireEvent.change(screen.getByLabelText("A line in the footer"), { target: { value: "Late" } });
    expect(
      await screen.findByText(
        "Your site changed since this page was opened. Reload it to keep editing.",
        {},
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    // Nothing more is sent from this editor, not even on leaving it.
    const sent = requests.filter((request) => request.method === "PATCH").length;
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requests.filter((request) => request.method === "PATCH")).toHaveLength(sent);
  });

  it("sends what is still waiting when the person leaves the editor", async () => {
    const requests = mock({
      [`GET ${SITE}`]: () => ok(site()),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      [`PATCH ${SITE}`]: () => ok(site()),
    });
    const { unmount } = page();
    fireEvent.click(await screen.findByRole("button", { name: "Header and footer" }));
    fireEvent.change(screen.getByLabelText("A line in the footer"), {
      target: { value: "Typed, then left" },
    });
    unmount();
    await waitFor(() => expect(requests.some((request) => request.method === "PATCH")).toBe(true));
    expect(
      (
        (await requests
          .find((request) => request.method === "PATCH")!
          .clone()
          .json()) as { changes: object }
      ).changes,
    ).toEqual({ "footer.note": { en: "Typed, then left", ar: "" } });
  });

  it("edits a list one item at a time: a new item opens, Cancel takes it away, Done saves it", async () => {
    const requests = mock({
      [`GET ${SITE}`]: () => ok(site({ settings: NO_HIGHLIGHTS })),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      [`PATCH ${SITE}`]: () => ok(site()),
    });
    page();
    const preview = await frame();
    fireEvent.click(await screen.findByRole("button", { name: "Home: highlights" }));
    expect(screen.getByText("Nothing here yet. Add the first item.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add an item" }));
    // One open at a time: nothing else can be added or opened meanwhile.
    expect(screen.getByRole("button", { name: "Add an item" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Nothing here yet. Add the first item.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add an item" }));
    const list = screen.getByRole("list");
    fireEvent.change(within(list).getByLabelText("Title"), { target: { value: "Made by hand" } });
    // Shown as it is typed, saved with Done: an item half written is never sent.
    expect(preview.last().settings.home.highlights.items).toEqual([
      { title: { en: "Made by hand", ar: "" }, text: { en: "", ar: "" } },
    ]);
    await new Promise((resolve) => setTimeout(resolve, 800));
    expect(requests.some((request) => request.method === "PATCH")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(within(list).getByText("Made by hand")).toBeInTheDocument();
    await waitFor(() => expect(requests.some((request) => request.method === "PATCH")).toBe(true));
    expect(
      (
        (await requests
          .find((request) => request.method === "PATCH")!
          .clone()
          .json()) as { changes: object }
      ).changes,
    ).toEqual({
      "home.highlights.items": [
        { title: { en: "Made by hand", ar: "" }, text: { en: "", ar: "" } },
      ],
    });

    // Cancel on an item that was there puts it back as it was.
    fireEvent.click(screen.getByRole("button", { name: "Edit: Made by hand" }));
    fireEvent.change(within(list).getByLabelText("Title"), {
      target: { value: "Changed my mind" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(within(list).getByText("Made by hand")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove: Made by hand" }));
    expect(screen.getByText("Nothing here yet. Add the first item.")).toBeInTheDocument();
  });

  it("edits each language's text apart in a store with two, in Arabic too", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mock({
      [`GET ${SITE}`]: () =>
        ok(site({ facts: { ...site().facts, languages: ["en", "ar"], defaultLanguage: "ar" } })),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      [`PATCH ${SITE}`]: () => ok(site()),
    });
    page();
    const preview = await frame("معاينة موقعك");
    expect(await screen.findByRole("heading", { name: "عدّل موقعك" })).toBeInTheDocument();
    expect(
      screen.getByText("كل تغيير بيتحفظ وإنت بتعمله. لو المتجر منشور، هيظهر فيه خلال ثواني."),
    ).toBeInTheDocument();
    // The store's default language is the one edited first.
    expect(
      within(screen.getByRole("tablist", { name: "لغة النص" })).getByRole("tab", {
        selected: true,
      }),
    ).toHaveTextContent("العربية");
    fireEvent.click(screen.getByRole("button", { name: "الرئيسية: البداية" }));
    const title = screen.getByLabelText("العنوان");
    expect(title).toHaveAttribute("dir", "rtl");
    fireEvent.change(title, { target: { value: "حقائب تدوم" } });
    expect(preview.last().settings.home.hero.title).toEqual({ en: "", ar: "حقائب تدوم" });
  });

  it("shows the preview in the language being edited, follows it when the preview changes language, and marks what is not translated", async () => {
    const settings = {
      ...DEFAULTS,
      home: {
        ...DEFAULTS.home,
        hero: { ...DEFAULTS.home.hero, title: { en: "Bags that last", ar: "" } },
      },
    } as StoreSite["settings"];
    mock({
      [`GET ${SITE}`]: () =>
        ok(site({ settings, facts: { ...site().facts, languages: ["en", "ar"] } })),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      [`PATCH ${SITE}`]: () => ok(site()),
    });
    page();
    const preview = await frame();
    const languages = within(await screen.findByRole("tablist", { name: "Text language" }));
    // Nothing is missing in the store's main language.
    expect(screen.queryByText(/to translate/)).not.toBeInTheDocument();

    fireEvent.mouseDown(languages.getByRole("tab", { name: "Arabic" }));
    expect(preview.last()).toEqual({ source: "orvistra-editor", type: "show", language: "ar" });
    // Counted on its group, and said under the field, with the text shoppers read meanwhile.
    const group = screen.getByRole("button", { name: /Home: opening/ });
    expect(within(group).getByText("1 to translate")).toBeInTheDocument();
    fireEvent.click(group);
    const title = screen.getByLabelText("Title");
    expect(title).toHaveValue("");
    expect(title).toHaveAttribute("placeholder", "Bags that last");
    expect(title).toHaveAccessibleDescription(
      "Not written in Arabic yet. Shoppers see the English text.",
    );
    fireEvent.change(title, { target: { value: "حقائب تدوم" } });
    expect(screen.queryByText("1 to translate")).not.toBeInTheDocument();
    expect(title).not.toHaveAccessibleDescription(
      "Not written in Arabic yet. Shoppers see the English text.",
    );

    // The preview's own language link was followed: the text edited is that language's.
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { source: PREVIEW_SOURCE, type: "ready", page: "home", language: "en" },
        origin: ORIGIN,
        source: preview.element.contentWindow,
      }),
    );
    await waitFor(() =>
      expect(languages.getByRole("tab", { selected: true })).toHaveTextContent("English"),
    );
    expect(screen.getByLabelText("Title")).toHaveValue("Bags that last");
  });

  it("says when a colour is hard to read, without refusing it", async () => {
    const hard = {
      ...DEFAULTS,
      theme: {
        ...DEFAULTS.theme,
        colors: { ...DEFAULTS.theme.colors, background: "#FFFFFF", text: "#EEEEEE" },
      },
    } as StoreSite["settings"];
    mock({
      [`GET ${SITE}`]: () => ok(site({ settings: hard })),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
    });
    page();
    const group = await screen.findByRole("button", { name: "Look" });
    // Not a problem to fix: nothing is counted, and it would be saved.
    expect(within(group).queryByText(/to fix/)).not.toBeInTheDocument();
    fireEvent.click(group);
    expect(screen.getByLabelText("Text colour")).toHaveAccessibleDescription(
      "This colour is hard to read on your background. Your pages use a readable one in its place.",
    );
    expect(screen.getByLabelText("Text colour")).not.toBeInvalid();
    expect(screen.getByLabelText("Main colour")).not.toHaveAccessibleDescription(/hard to/);
  });

  it("offers social links from the brief, and adds one only when it is chosen", async () => {
    const requests = mock({
      [`GET ${SITE}`]: () =>
        ok(
          site({
            facts: {
              ...site().facts,
              channels: [
                { channel: "instagram", handle: "@test_brand_1" },
                { channel: "website", handle: "https://example.test" },
              ],
            },
          }),
        ),
      [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }),
      [`PATCH ${SITE}`]: () => ok(site()),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Announcement and social links" }));
    expect(screen.getByText("From your brief:")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "PATCH")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Add Instagram" }));
    await waitFor(() => expect(requests.some((request) => request.method === "PATCH")).toBe(true), {
      timeout: 3000,
    });
    expect(
      (
        (await requests
          .find((request) => request.method === "PATCH")!
          .clone()
          .json()) as { changes: object }
      ).changes,
    ).toEqual({
      "site.social": [{ network: "instagram", url: "https://www.instagram.com/test_brand_1" }],
    });
    // Listed by its network's name, and not offered again.
    expect(screen.getByRole("button", { name: "Edit: Instagram" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Instagram" })).not.toBeInTheDocument();

    // One added by hand: an address is typed, and one that is no https address is not saved.
    fireEvent.click(screen.getByRole("button", { name: "Add an item" }));
    const address = screen.getByLabelText("Address");
    expect(address).toHaveAttribute("dir", "ltr");
    fireEvent.change(address, { target: { value: "not an address" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByText("Check this.")).toBeInTheDocument();
    expect(requests.filter((request) => request.method === "PATCH")).toHaveLength(1);
  });
});
