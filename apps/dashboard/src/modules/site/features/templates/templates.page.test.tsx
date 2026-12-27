import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { defaultSettings, essential, PREVIEW_SOURCE, showcase } from "@orvistra/templates";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { SiteTemplates } from "../../shared/site.service";
import { TemplatesPage } from "./templates.page";

const TEMPLATES = "/v1/workspaces/w1/store/site/templates";
const CHOOSE = `${TEMPLATES}/current`;
const PREVIEW = "/v1/workspaces/w1/store/preview";
const PREVIEW_URL = `https://preview.stores.test/${"a".repeat(43)}`;
const ORIGIN = "https://preview.stores.test";

const offer = (over: Partial<SiteTemplates> = {}): SiteTemplates => ({
  current: "essential",
  public: false,
  canEdit: true,
  templates: [
    {
      key: "essential",
      version: essential.version,
      saved: true,
      settings: defaultSettings(essential),
      pictures: {},
      models: [], videos: {},
      demo: null,
    },
    {
      key: "showcase",
      version: showcase.version,
      saved: false,
      settings: defaultSettings(showcase),
      pictures: {},
      models: [], videos: {},
      demo: null,
    },
  ],
  ...over,
});
const link = { [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }) };
const page = () =>
  renderWithApp(
    <TemplatesPage
      workspaceId="w1"
      back={(label) => <a href="/website">{label}</a>}
      editor={(label) => <a href="/editor">{label}</a>}
    />,
  );
const FILL = "/v1/workspaces/w1/store/site/fill";
const DEMO = "https://demo.stores.test";
/** With each template's sample store, as the API gives it where the stores' address is set. */
const withDemos = (over: Partial<SiteTemplates> = {}) =>
  offer({
    templates: offer().templates.map((item) => ({ ...item, demo: `${DEMO}/${item.key}` })),
    ...over,
  });
const list = () => screen.findByRole("list", { name: "Templates" });
const card = async (name: string) => within(await list()).getByRole("listitem", { name });
/** Opens the store in one template, in the dialog, and gives back the dialog. */
const view = async (name: string) => {
  fireEvent.click(within(await card(name)).getByRole("button", { name: `View ${name}` }));
  // Titled "Your store in …" when it shows the store itself, and with the template's name alone on its sample store.
  return screen.findByRole("dialog", { name: new RegExp(`^(Your store in )?${name}$`) });
};

/** docs/features/sites/templates.md, "Changing template" */
describe("TemplatesPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then every template with its picture, the one in use, and no preview until one is viewed", async () => {
    mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer()), ...link });
    const { container } = page();
    expect(screen.getByRole("status")).toHaveTextContent("Loading the templates…");
    const first = await card("Essential");
    const second = await card("Showcase");
    expect(first).toHaveTextContent("In use");
    expect(second).toHaveTextContent(showcase.summary.en);
    expect(second).not.toHaveTextContent("In use");
    expect(container.querySelectorAll("img")).toHaveLength(2);
    // Nothing to change to on the one in use, and nothing drawn yet.
    expect(within(first).queryByRole("button", { name: /^Use / })).not.toBeInTheDocument();
    expect(within(second).getByRole("button", { name: "Use Showcase" })).toBeInTheDocument();
    expect(screen.queryByTitle(/Your store in/)).not.toBeInTheDocument();
  });

  it("draws the store in the template viewed, by telling the store's own page, and saves nothing", async () => {
    const requests = mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer()), ...link });
    page();
    const dialog = await view("Showcase");
    expect(dialog).toHaveTextContent("visitors don't see it");
    const element = (await within(dialog).findByTitle(
      "Your store in Showcase",
    )) as HTMLIFrameElement;
    expect(element).toHaveAttribute("src", PREVIEW_URL);
    const posted = vi.spyOn(element.contentWindow!, "postMessage");
    // Not before the page in the frame says it is there.
    expect(posted).not.toHaveBeenCalled();
    fireEvent(
      window,
      new MessageEvent("message", {
        origin: ORIGIN,
        source: element.contentWindow,
        data: { source: PREVIEW_SOURCE, type: "ready", page: "home", language: "en" },
      }),
    );
    await waitFor(() =>
      expect(posted).toHaveBeenLastCalledWith(
        expect.objectContaining({
          type: "settings",
          template: "showcase",
          version: showcase.version,
          settings: defaultSettings(showcase),
        }),
        ORIGIN,
      ),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // The one in use says so, and offers no change.
    const inUse = await view("Essential");
    expect(inUse).toHaveTextContent("Your store uses Essential.");
    expect(within(inUse).queryByRole("button", { name: /^Use / })).not.toBeInTheDocument();
    expect(requests.map(({ method }) => method)).not.toContain("PUT");
  });

  it.each([
    [true, /visitors see the new template at once/],
    [false, /nobody sees the change but your team/],
  ])(
    "changes it from its card after a confirmation that says who sees it (public: %s)",
    async (isPublic, says) => {
      let sent: unknown;
      mockApi({
        [`GET ${TEMPLATES}`]: () => ok(offer({ public: isPublic })),
        [`PUT ${CHOOSE}`]: async (request: Request) => {
          sent = await request.json();
          return ok(offer({ public: isPublic, current: "showcase" }));
        },
        ...link,
      });
      page();
      fireEvent.click(within(await card("Showcase")).getByRole("button", { name: "Use Showcase" }));
      const dialog = await screen.findByRole("dialog", { name: "Change your store to Showcase?" });
      expect(dialog).toHaveTextContent(says);
      fireEvent.click(within(dialog).getByRole("button", { name: "Use Showcase" }));
      expect(await screen.findByText("Your store uses Showcase now.")).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(sent).toEqual({ template: "showcase" });
      expect(await card("Showcase")).toHaveTextContent("In use");
    },
  );

  it("shows the template's sample store first, then the person's own store in it by a switch", async () => {
    mockApi({ [`GET ${TEMPLATES}`]: () => ok(withDemos()), ...link });
    page();
    const dialog = await view("Showcase");
    expect(within(dialog).getByTitle("A sample store in Showcase")).toHaveAttribute(
      "src",
      `${DEMO}/showcase`,
    );
    expect(dialog).toHaveTextContent("with sample products and words");
    fireEvent.mouseDown(within(dialog).getByRole("tab", { name: "Your store" }));
    expect(await within(dialog).findByTitle("Your store in Showcase")).toHaveAttribute(
      "src",
      PREVIEW_URL,
    );
    expect(within(dialog).queryByTitle("A sample store in Showcase")).not.toBeInTheDocument();
  });

  it("after a change, offers the Web designer to adapt the texts from the template left, and says where to follow it", async () => {
    let asked: unknown;
    // The API remembers the change, however often it is asked again.
    let current = "essential";
    mockApi({
      [`GET ${TEMPLATES}`]: () => ok(offer({ current })),
      [`PUT ${CHOOSE}`]: () => {
        current = "showcase";
        return ok(offer({ current }));
      },
      [`GET ${FILL}/cost`]: () => ok({ texts: 40, pictures: 90, videos: 0, photosMax: 0, picturePlaces: ["home.story.picture"], videoError: null }),
      [`POST ${FILL}`]: async (request: Request) => {
        asked = await request.json();
        return ok({ id: "f1", status: "queued" }, 201);
      },
      ...link,
    });
    page();
    fireEvent.click(within(await card("Showcase")).getByRole("button", { name: "Use Showcase" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Use Showcase" }),
    );
    expect(await screen.findByText("Your store uses Showcase now.")).toBeInTheDocument();
    expect(
      screen.getByText(/write your texts for Showcase, reusing your own words from Essential/),
    ).toBeInTheDocument();
    expect(await screen.findByText(/uses up to 40 AI credits/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Let your team adapt your texts" }));
    expect(
      await screen.findByText("Your Web designer is adapting your texts. Follow it in the editor."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the editor" })).toBeInTheDocument();
    expect(asked).toEqual({
      template: "showcase",
      version: showcase.version,
      from: "essential",
      pictures: false,
    });
  });

  it("offers no adapting when nothing was written in the template left, and says what to do instead", async () => {
    const left = offer().templates.map((item) => ({ ...item, saved: item.key === "showcase" }));
    // The API remembers the change, however often it is asked again.
    let current = "essential";
    mockApi({
      [`GET ${TEMPLATES}`]: () => ok(offer({ current, templates: left })),
      [`PUT ${CHOOSE}`]: () => {
        current = "showcase";
        return ok(offer({ current, templates: left }));
      },
      ...link,
    });
    page();
    fireEvent.click(within(await card("Showcase")).getByRole("button", { name: "Use Showcase" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Use Showcase" }),
    );
    expect(await screen.findByText(/You hadn't written anything in Essential yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the editor" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Let your team adapt your texts" }),
    ).not.toBeInTheDocument();
  });

  it("says why the Web designer could not start adapting", async () => {
    // The API remembers the change, however often it is asked again.
    let current = "essential";
    mockApi({
      [`GET ${TEMPLATES}`]: () => ok(offer({ current })),
      [`PUT ${CHOOSE}`]: () => {
        current = "showcase";
        return ok(offer({ current }));
      },
      [`GET ${FILL}/cost`]: () => ok({ texts: 40, pictures: 90, videos: 0, photosMax: 0, picturePlaces: ["home.story.picture"], videoError: null }),
      [`POST ${FILL}`]: () => apiError(409, "fill_running"),
      ...link,
    });
    page();
    fireEvent.click(within(await card("Showcase")).getByRole("button", { name: "Use Showcase" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Use Showcase" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Let your team adapt your texts" }));
    expect(await screen.findByText(/Your Web designer couldn't start\./)).toBeInTheDocument();
  });

  it("changes it from the preview too, and closes it", async () => {
    mockApi({
      [`GET ${TEMPLATES}`]: () => ok(offer()),
      [`PUT ${CHOOSE}`]: () => ok(offer({ current: "showcase" })),
      ...link,
    });
    page();
    const preview = await view("Showcase");
    fireEvent.click(within(preview).getByRole("button", { name: "Use Showcase" }));
    const confirm = await screen.findByRole("dialog", { name: "Change your store to Showcase?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Use Showcase" }));
    expect(await screen.findByText("Your store uses Showcase now.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("says why it was refused and stays open to try again", async () => {
    mockApi({
      [`GET ${TEMPLATES}`]: () => ok(offer()),
      [`PUT ${CHOOSE}`]: () => apiError(409, "site_proposal_open"),
      ...link,
    });
    page();
    fireEvent.click(within(await card("Showcase")).getByRole("button", { name: "Use Showcase" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Use Showcase" }));
    expect(
      await within(dialog).findByText(
        "A proposal for your site is waiting. Approve or discard it first.",
      ),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Use Showcase" })).toBeEnabled(),
    );
  });

  it("lets a member look and not change", async () => {
    mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer({ canEdit: false })), ...link });
    page();
    expect(
      await screen.findByText(/The account's owner and admins change it\./),
    ).toBeInTheDocument();
    expect(
      within(await card("Showcase")).queryByRole("button", { name: "Use Showcase" }),
    ).not.toBeInTheDocument();
    const dialog = await view("Showcase");
    expect(await within(dialog).findByTitle("Your store in Showcase")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Use Showcase" })).not.toBeInTheDocument();
  });

  it("says why when the templates or the preview cannot be read, and tries again", async () => {
    let templatesFail = true;
    let previewFails = true;
    mockApi({
      [`GET ${TEMPLATES}`]: () => (templatesFail ? apiError(403, "forbidden") : ok(offer())),
      [`GET ${PREVIEW}`]: () =>
        previewFails ? apiError(403, "forbidden") : ok({ url: PREVIEW_URL }),
    });
    page();
    expect(await screen.findByText(/We couldn't load the templates\./)).toBeInTheDocument();
    templatesFail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await list();
    const dialog = await view("Essential");
    expect(await within(dialog).findByText(/We couldn't open the preview\./)).toBeInTheDocument();
    previewFails = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
    expect(await within(dialog).findByTitle("Your store in Essential")).toBeInTheDocument();
  });

  it("asks for a reload when the API offers a template this page does not know", async () => {
    mockApi({
      [`GET ${TEMPLATES}`]: () =>
        ok(
          offer({
            templates: [
              ...offer().templates,
              { key: "newer", version: 1, saved: false, settings: {}, pictures: {}, models: [], videos: {}, demo: null },
            ],
          }),
        ),
      ...link,
    });
    page();
    expect(await screen.findByRole("button", { name: "Reload" })).toBeInTheDocument();
  });

  it("asks for an address when the store has none", async () => {
    mockApi({ [`GET ${TEMPLATES}`]: () => apiError(409, "store_not_set_up"), ...link });
    page();
    expect(
      await screen.findByText(
        "Choose your store's address first. Then you can choose its template.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your website" })).toBeInTheDocument();
  });

  it("speaks Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer()), ...link });
    page();
    const showcaseCard = within(await screen.findByRole("list", { name: "القوالب" })).getByRole(
      "listitem",
      { name: "الفاترينة" },
    );
    expect(
      within(showcaseCard).getByRole("button", { name: "استخدم قالب الفاترينة" }),
    ).toBeInTheDocument();
    fireEvent.click(within(showcaseCard).getByRole("button", { name: "عاين قالب الفاترينة" }));
    expect(
      await screen.findByRole("dialog", { name: "متجرك في قالب الفاترينة" }),
    ).toBeInTheDocument();
  });
});
