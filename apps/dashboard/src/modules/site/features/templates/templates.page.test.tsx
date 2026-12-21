import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { defaultSettings, essential, PREVIEW_SOURCE, shelf } from "@orvistra/templates";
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
    { key: "essential", version: essential.version, settings: defaultSettings(essential), pictures: {} },
    { key: "shelf", version: shelf.version, settings: defaultSettings(shelf), pictures: {} },
  ],
  ...over,
});
const link = { [`GET ${PREVIEW}`]: () => ok({ url: PREVIEW_URL }) };
const page = () => renderWithApp(<TemplatesPage workspaceId="w1" back={(label) => <a href="/website">{label}</a>} />);
const list = () => screen.findByRole("list", { name: "Templates" });
const pick = async (name: RegExp) => fireEvent.click(within(await list()).getByRole("button", { name }));

/** docs/features/sites/templates.md, "Changing template" */
describe("TemplatesPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then every template, the one in use, and the store in it", async () => {
    mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer()), ...link });
    page();
    expect(screen.getByRole("status")).toHaveTextContent("Loading the templates…");
    const [first, second] = within(await list()).getAllByRole("button");
    expect(first).toHaveTextContent("Essential");
    expect(first).toHaveTextContent("In use");
    expect(first).toHaveAttribute("aria-pressed", "true");
    expect(second).toHaveTextContent(shelf.summary.en);
    expect(second).not.toHaveTextContent("In use");
    expect(await screen.findByTitle("Your store in Essential")).toHaveAttribute("src", PREVIEW_URL);
    // Nothing to change to yet.
    expect(screen.getByText("Your store uses Essential.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Use / })).not.toBeInTheDocument();
  });

  it("draws the store in the template picked, by telling the store's own page, and saves nothing", async () => {
    const requests = mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer()), ...link });
    page();
    const element = (await screen.findByTitle("Your store in Essential")) as HTMLIFrameElement;
    const posted = vi.spyOn(element.contentWindow!, "postMessage");
    await pick(/Shelf/);
    // Not before the page in the frame says it is there.
    expect(posted).not.toHaveBeenCalled();
    fireEvent(window, new MessageEvent("message", { origin: ORIGIN, source: element.contentWindow, data: { source: PREVIEW_SOURCE, type: "ready", page: "home", language: "en" } }));
    await waitFor(() => expect(posted).toHaveBeenLastCalledWith(expect.objectContaining({ type: "settings", template: "shelf", version: shelf.version, settings: defaultSettings(shelf) }), ORIGIN));
    await pick(/Essential/);
    await waitFor(() => expect(posted).toHaveBeenLastCalledWith(expect.objectContaining({ template: "essential" }), ORIGIN));
    expect(requests.map(({ method }) => method)).not.toContain("PUT");
  });

  it.each([
    [true, /visitors see the new template at once/],
    [false, /nobody sees the change but your team/],
  ])("changes it after a confirmation that says who sees it (public: %s)", async (isPublic, says) => {
    let sent: unknown;
    mockApi({
      [`GET ${TEMPLATES}`]: () => ok(offer({ public: isPublic })),
      [`PUT ${CHOOSE}`]: async (request: Request) => {
        sent = await request.json();
        return ok(offer({ public: isPublic, current: "shelf" }));
      },
      ...link,
    });
    page();
    await pick(/Shelf/);
    fireEvent.click(screen.getByRole("button", { name: "Use Shelf" }));
    const dialog = await screen.findByRole("dialog", { name: "Change your store to Shelf?" });
    expect(dialog).toHaveTextContent(says);
    fireEvent.click(within(dialog).getByRole("button", { name: "Use Shelf" }));
    expect(await screen.findByText("Your store uses Shelf now.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sent).toEqual({ template: "shelf" });
    expect(within(await list()).getByRole("button", { name: /Shelf/ })).toHaveTextContent("In use");
  });

  it("says why it was refused and stays open to try again", async () => {
    mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer()), [`PUT ${CHOOSE}`]: () => apiError(409, "site_proposal_open"), ...link });
    page();
    await pick(/Shelf/);
    fireEvent.click(screen.getByRole("button", { name: "Use Shelf" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Use Shelf" }));
    expect(await within(dialog).findByText("A proposal for your site is waiting. Approve or discard it first.")).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Use Shelf" })).toBeEnabled());
  });

  it("lets a member look and not change", async () => {
    mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer({ canEdit: false })), ...link });
    page();
    await pick(/Shelf/);
    expect(screen.getByText(/The account's owner and admins change it\./)).toBeInTheDocument();
    expect(await screen.findByTitle("Your store in Shelf")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use Shelf" })).not.toBeInTheDocument();
  });

  it("says why when the templates or the preview cannot be read, and tries again", async () => {
    let fails = true;
    mockApi({ [`GET ${TEMPLATES}`]: () => (fails ? apiError(403, "forbidden") : ok(offer())), [`GET ${PREVIEW}`]: () => (fails ? apiError(403, "forbidden") : ok({ url: PREVIEW_URL })) });
    page();
    expect(await screen.findByText(/We couldn't load the templates\./)).toBeInTheDocument();
    fails = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await list();
    expect(await screen.findByText(/We couldn't open the preview\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTitle("Your store in Essential")).toBeInTheDocument();
  });

  it("asks for a reload when the API offers a template this page does not know", async () => {
    mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer({ templates: [...offer().templates, { key: "newer", version: 1, settings: {}, pictures: {} }] })), ...link });
    page();
    expect(await screen.findByRole("button", { name: "Reload" })).toBeInTheDocument();
  });

  it("asks for an address when the store has none", async () => {
    mockApi({ [`GET ${TEMPLATES}`]: () => apiError(409, "store_not_set_up"), ...link });
    page();
    expect(await screen.findByText("Choose your store's address first. Then you can choose its template.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your website" })).toBeInTheDocument();
  });

  it("speaks Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${TEMPLATES}`]: () => ok(offer()), ...link });
    page();
    fireEvent.click(within(await screen.findByRole("list", { name: "القوالب" })).getByRole("button", { name: /الرف/ }));
    expect(screen.getByRole("button", { name: "استخدم قالب الرف" })).toBeInTheDocument();
  });
});
