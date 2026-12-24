import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import * as service from "../../shared/brand.service";
import { BrandPage } from "./brand.page";

// jsdom's File cannot go into Node's fetch, so the form is not sent here: the test checks what
// is handed to the service, and the e2e test sends a real file.
vi.mock("../../shared/brand.service", async (original) => ({
  ...(await original<typeof service>()),
  uploadFile: vi.fn(),
}));
const uploadFile = vi.mocked(service.uploadFile);

const BRAND = "/v1/workspaces/w1/brand";
const FILES = "/v1/workspaces/w1/files";
const BRIEF = "/v1/workspaces/w1/brief";

const file = (extra: object) => ({
  id: "f1",
  kind: "photo",
  name: "tote.jpg",
  mimeType: "image/jpeg",
  sizeBytes: 2 * 1024 * 1024,
  width: 800,
  height: 800,
  hasThumbnail: true,
  uploadedByName: "Test Owner",
  createdAt: "2026-01-05T09:00:00.000Z",
  logoSlot: null,
  photoLabel: null,
  productId: null,
  ...extra,
});
const navy = { id: "c1", hex: "#1A2B3C", name: "Deep navy", role: "main" };
const empty = {
  colors: [],
  fonts: { heading: null, body: null },
  fontChoices: ["Cairo", "Tajawal"],
  logos: { uploaded: null, main: null, dark: null },
  canEdit: true,
};
const page = (items: object[]) => ({ items, total: items.length, page: 1, pageSize: 24, workspaceBytes: 0, canManage: true });
const brief = { products: [{ id: "p1", name: "Classic tote" }] };

const card = (name: string) => screen.getByRole("region", { name });
/** An empty kit opens on the logo alone: this chooses the whole kit instead. */
const byHand = async () => fireEvent.click(await screen.findByRole("button", { name: "Set it up yourself" }));
/** Picks from a list the way a keyboard does (Radix selects do not open on a jsdom click). */
async function choose(label: string, option: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "ArrowDown" });
  fireEvent.keyDown(await screen.findByRole("option", { name: option }), { key: "Enter" });
}
/** Drops a file the way "browse" does: through the zone's hidden chooser. */
function pick(region: HTMLElement, picked: File) {
  const input = region.querySelector<HTMLInputElement>('input[type="file"]')!;
  fireEvent.change(input, { target: { files: [picked] } });
}
const image = (name: string, type: string, size = 1_000) => {
  const made = new File(["x"], name, { type });
  Object.defineProperty(made, "size", { value: size });
  return made;
};

describe("BrandPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    uploadFile.mockReset();
    window.localStorage.clear();
  });

  it("adds a colour in a dialog: picked by eye or typed as a hex code, shown as it will look", async () => {
    let brand: object = empty;
    const requests = mockApi({
      [`GET ${BRAND}`]: () => ok(brand),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
      [`POST ${BRAND}/colors`]: async (request) => {
        const color = { id: "c1", ...(await request.json()) };
        brand = { ...empty, colors: [color] };
        return ok(color, 201);
      },
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    await byHand();
    expect(await screen.findByRole("heading", { name: "Your brand" })).toBeInTheDocument();
    const colors = card("Colours");
    expect(within(colors).getByText("No colours yet.")).toBeInTheDocument();

    fireEvent.click(within(colors).getByRole("button", { name: "Add a colour" }));
    const dialog = await screen.findByRole("dialog", { name: "Add a colour" });
    const preview = within(dialog).getByTestId("brand-color-preview");
    expect(preview).toHaveTextContent("Your colour shows here.");

    // Not a colour: nothing is sent, and the field says why.
    fireEvent.change(within(dialog).getByLabelText("Hex code"), { target: { value: "navy" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Enter a hex code, such as #1A2B3C.")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "POST")).toBe(false);

    // Picked by eye: the hex field and the tile follow the picker.
    const hue = within(dialog).getByRole("slider", { name: "Hue" });
    hue.focus();
    fireEvent.keyDown(hue, { key: "ArrowRight" });
    await waitFor(() => expect(within(dialog).getByLabelText("Hex code")).toHaveValue("#2E59E6"));
    expect(preview).toHaveStyle({ backgroundColor: "#2E59E6" });
    expect(within(dialog).queryByText("Enter a hex code, such as #1A2B3C.")).not.toBeInTheDocument();

    // Typed: the picker and the tile follow the field, and the tile reads in white on a dark colour.
    fireEvent.change(within(dialog).getByLabelText("Hex code"), { target: { value: "1a2b3c" } });
    await waitFor(() => expect(hue).toHaveAttribute("aria-valuenow", "210"));
    expect(preview).toHaveStyle({ backgroundColor: "#1A2B3C", color: "#FFFFFF" });
    expect(preview).toHaveTextContent("Your brand");
    fireEvent.change(within(dialog).getByLabelText("Name (optional)"), { target: { value: "Deep navy" } });
    expect(preview).toHaveTextContent("Deep navy");
    await choose("Role", "Main");
    // This browser cannot pick from the screen, so the button is not offered.
    expect(within(dialog).queryByRole("button", { name: "Pick from your screen" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(await within(colors).findByRole("button", { name: "Edit Deep navy" })).toBeInTheDocument();
    const sent = requests.find((request) => request.method === "POST")!;
    expect(await sent.json()).toEqual({ hex: "#1A2B3C", name: "Deep navy", role: "main" });
    expect(within(colors).getByText("Main")).toBeInTheDocument();
    expect(within(colors).getByText("#1A2B3C")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit fonts" })).toBeEnabled();
  });

  it("changes a colour from its own values, takes one picked from the screen, and closes without saving on Cancel", async () => {
    vi.stubGlobal(
      "EyeDropper",
      class {
        open = () => Promise.resolve({ sRGBHex: "#ff8800" });
      },
    );
    let brand: object = { ...empty, colors: [navy] };
    const requests = mockApi({
      [`GET ${BRAND}`]: () => ok(brand),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
      [`PUT ${BRAND}/colors/c1`]: async (request) => {
        const color = { ...navy, ...(await request.json()) };
        brand = { ...empty, colors: [color] };
        return ok(color);
      },
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Deep navy" }));
    let dialog = await screen.findByRole("dialog", { name: "Change this colour" });
    expect(within(dialog).getByLabelText("Hex code")).toHaveValue(navy.hex);
    expect(within(dialog).getByLabelText("Name (optional)")).toHaveValue("Deep navy");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests.some((request) => request.method === "PUT")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Edit Deep navy" }));
    dialog = await screen.findByRole("dialog", { name: "Change this colour" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Pick from your screen" }));
    await waitFor(() => expect(within(dialog).getByLabelText("Hex code")).toHaveValue("#FF8800"));
    // A light colour reads in black.
    expect(within(dialog).getByTestId("brand-color-preview")).toHaveStyle({ backgroundColor: "#FF8800", color: "#000000" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await requests.find((request) => request.method === "PUT")!.json()).toMatchObject({ hex: "#FF8800", name: "Deep navy" });
  });

  it("removes a colour, and says so when it could not", async () => {
    let fail = true;
    let brand: object = { ...empty, colors: [navy] };
    mockApi({
      [`GET ${BRAND}`]: () => ok(brand),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
      [`DELETE ${BRAND}/colors/c1`]: () => {
        if (fail) return apiError(500, "internal_error");
        brand = empty;
        return { status: 204 };
      },
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Remove Deep navy" }));
    expect(await screen.findByText("We couldn't remove that colour. Try again.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Remove Deep navy" }));
    expect(await screen.findByText("No colours yet.")).toBeInTheDocument();
  });

  it("takes the colours from the main logo in one click, and says why when it cannot", async () => {
    let fail = true;
    let brand: object = { ...empty, logos: { main: file({ kind: "logo", logoSlot: "main", name: "logo.png" }), dark: null } };
    mockApi({
      [`GET ${BRAND}`]: () => ok(brand),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
      [`POST ${BRAND}/colors/from-logo`]: () => {
        if (fail) return apiError(409, "brand_logo_unreadable");
        brand = { ...brand, colors: [navy] };
        return ok(brand);
      },
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Take colours from logo" }));
    expect(await screen.findByText("We couldn't read colours from this logo. Choose them yourself instead.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Take colours from logo" }));
    expect(await screen.findByText("Deep navy")).toBeInTheDocument();
  });

  it("keeps the logo on the page as one row: colours and fonts again in one click, and a redraw that fills the brand's two logos from the uploaded one", async () => {
    const logo = file({ id: "l1", kind: "logo", logoSlot: "uploaded", name: "logo.png", mimeType: "image/png" });
    const made = (id: string, logoSlot: string) => file({ id, kind: "logo", logoSlot, name: "logo.png", mimeType: "image/png" });
    let brand: object = { ...empty, colors: [navy], fonts: { heading: "Rubik", body: "Rubik" }, logos: { uploaded: logo, main: null, dark: null }, redraw: "open", fontSuggestion: "open" };
    let failRedraw = true;
    const requests = mockApi({
      [`GET ${BRAND}`]: () => ok(brand),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
      "GET /v1/me": () => ok({}),
      [`POST ${BRAND}/identity/from-logo`]: () => ok({ colors: "set", fonts: "suggested", suggestion: { heading: "Cairo", body: null }, credits: 1 }),
      [`PUT ${BRAND}/fonts`]: () => ok(brand),
      [`POST ${BRAND}/logo/redraw`]: () => {
        if (failRedraw) return apiError(422, "brand_logo_redraw_failed");
        brand = { ...brand, logos: { uploaded: logo, main: made("m1", "main"), dark: null } };
        return ok({ main: made("m1", "main"), dark: null, mainMissing: null, darkMissing: "no_credits", credits: 8 });
      },
    });
    const sent = (end: string) => requests.filter((r) => r.url.endsWith(end));
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    const place = (await screen.findByRole("heading", { name: "Your uploaded logo" })).closest("[data-slot=card]") as HTMLElement;
    // One quiet row: the input to drop another logo opens from it, and nothing ran by itself.
    expect(within(place).queryByRole("group", { name: "Your uploaded logo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Set it up yourself" })).not.toBeInTheDocument();
    expect(sent("/identity/from-logo")).toHaveLength(0);
    fireEvent.click(within(place).getByRole("button", { name: "Replace logo" }));
    expect(within(place).getByRole("group", { name: "Your uploaded logo" })).toBeInTheDocument();

    // One button, one call: the colours are set; fonts the person chose wait for a yes.
    fireEvent.click(within(place).getByRole("button", { name: "Set colours and fonts from logo" }));
    expect(await within(place).findByText("Your colours are set from your logo.")).toBeInTheDocument();
    expect(within(place).queryByRole("group", { name: "Your uploaded logo" })).not.toBeInTheDocument();
    expect(within(place).getByText("These fonts suit your logo. Yours stay until you use these.")).toBeInTheDocument();
    expect(within(place).getByText("No match")).toBeInTheDocument();
    expect(sent("/identity/from-logo")).toHaveLength(1);
    expect(sent("/brand/fonts")).toHaveLength(0);
    fireEvent.click(within(place).getByRole("button", { name: "Use these fonts" }));
    expect(await within(place).findByText("These are your fonts now.")).toBeInTheDocument();
    // The part with no match keeps the font the brand has.
    expect(await sent("/brand/fonts")[0]!.json()).toEqual({ heading: "Cairo", body: "Rubik" });

    await waitFor(() => expect(within(place).getByRole("button", { name: "Draw my brand's logos" })).toBeEnabled());
    fireEvent.click(within(place).getByRole("button", { name: "Draw my brand's logos" }));
    expect(await within(place).findByText("Your Designer couldn't redraw this logo. Your logo is unchanged. Try again.")).toBeInTheDocument();
    failRedraw = false;
    // A button stays busy a moment after a fast answer.
    await waitFor(() => expect(within(place).getByRole("button", { name: "Draw my brand's logos" })).toBeEnabled());
    fireEvent.click(within(place).getByRole("button", { name: "Draw my brand's logos" }));
    // The versions are in the brand at once: the main logo is drawn, and the one skipped says why.
    expect(await within(place).findByText("Your brand's logos are drawn from your logo.")).toBeInTheDocument();
    expect(within(place).getByText(/This used 8 credits/)).toBeInTheDocument();
    expect(within(place).getByRole("link", { name: "Download PNG: Main logo" })).toHaveAttribute("href", expect.stringContaining("/files/m1/content?download=1"));
    expect(within(place).getByText("Skipped: there were not enough AI credits left for this one.")).toBeInTheDocument();
    expect(within(place).queryByRole("button", { name: /^Use/ })).not.toBeInTheDocument();
    // The kit shows the main logo, and the uploaded one is still the row's.
    expect(await within(card("Logos")).findByRole("button", { name: "Replace: Main logo" })).toBeInTheDocument();
    expect(within(place).getByRole("img", { name: "Your logo now" })).toHaveAttribute("src", expect.stringContaining("/files/l1/"));
    expect(within(place).getByRole("button", { name: "Redraw again" })).toBeInTheDocument();
  });

  it("offers no redraw when the API says it is unavailable", async () => {
    const dark = file({ id: "l2", kind: "logo", logoSlot: "dark", name: "logo-dark.png" });
    mockApi({
      [`GET ${BRAND}`]: () => ok({ ...empty, colors: [navy], logos: { main: file({ kind: "logo", logoSlot: "main", name: "logo.png" }), dark }, redraw: "unavailable", fontSuggestion: "unavailable" }),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    expect(await screen.findByRole("button", { name: "Set colours and fonts from logo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Draw my brand's logos" })).not.toBeInTheDocument();
  });

  it("offers taking colours from the logo only once there is one", async () => {
    mockApi({ [`GET ${BRAND}`]: () => ok(empty), [`GET ${FILES}`]: () => ok(page([])), [`GET ${BRIEF}`]: () => ok(brief) });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    await byHand();
    expect(await screen.findByText("Add your main logo and its colours can be taken in one click.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Take colours from logo" })).not.toBeInTheDocument();
  });

  it("saves the fonts: one from the list, shown at work in its own font, and another by name", async () => {
    let brand: object = empty;
    const requests = mockApi({
      [`GET ${BRAND}`]: () => ok(brand),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
      [`PUT ${BRAND}/fonts`]: async (request) => {
        brand = { ...empty, fonts: await request.json() };
        return ok(brand);
      },
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    await byHand();
    const fonts = await screen.findByRole("region", { name: "Fonts" });
    expect(within(fonts).getAllByText("Not chosen")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Edit fonts" }));
    // Each name in the list is written in its own font.
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Headings" }), { key: "ArrowDown" });
    expect((await screen.findByRole("option", { name: "Tajawal" })).style.fontFamily).toContain("Tajawal");
    expect(screen.getByRole("option", { name: "No font" }).style.fontFamily).toBe("");
    fireEvent.keyDown(screen.getByRole("option", { name: "Cairo" }), { key: "Enter" });
    // The font chosen is shown at work, in English and in Arabic.
    const sample = await within(fonts).findByTestId("brand-font-sample-heading");
    expect(sample.style.fontFamily).toContain("Cairo");
    expect(sample).toHaveTextContent("A headline in this font");
    expect(sample).toHaveTextContent("عنوان مكتوب بالخط ده");
    await choose("Body text", "Tajawal");
    expect(within(fonts).getByTestId("brand-font-sample-body").style.fontFamily).toContain("Tajawal");
    // A font named by hand cannot be shown.
    await choose("Body text", "Another font");
    expect(within(fonts).queryByTestId("brand-font-sample-body")).not.toBeInTheDocument();
    expect(within(fonts).getByText("We can only show a preview for fonts in the list.")).toBeInTheDocument();
    // Another font needs its name.
    fireEvent.click(within(fonts).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByLabelText("Body text: Font name")).toHaveAttribute("aria-invalid", "true"));
    fireEvent.change(screen.getByLabelText("Body text: Font name"), { target: { value: "My Own Font" } });
    fireEvent.click(within(fonts).getByRole("button", { name: "Save" }));

    expect(await within(fonts).findByText("My Own Font")).toBeInTheDocument();
    expect(within(fonts).getByText("Cairo")).toBeInTheDocument();
    // The summary shows the saved font at work too; the one named by hand has no preview.
    expect(within(fonts).getByTestId("brand-font-sample-heading").style.fontFamily).toContain("Cairo");
    expect(within(fonts).queryByTestId("brand-font-sample-body")).not.toBeInTheDocument();
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({ heading: "Cairo", body: "My Own Font" });
  });

  it("uploads a logo to its slot, and refuses one that does not fit before sending it", async () => {
    let brand: object = empty;
    mockApi({
      [`GET ${BRAND}`]: () => ok(brand),
      [`POST ${BRAND}/colors/from-logo`]: () => ok(brand),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
    });
    uploadFile.mockImplementation(async () => {
      const logo = file({ id: "l1", kind: "logo", name: "logo.png", mimeType: "image/png", logoSlot: "main" });
      brand = { ...empty, logos: { uploaded: null, main: logo, dark: null } };
      return logo as service.WorkspaceFile;
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={5_000} />);
    await byHand();
    const logos = await screen.findByRole("region", { name: "Logos" });
    const main = within(logos).getByRole("group", { name: "Main logo" });

    // A JPEG is not a logo: the zone says so.
    pick(main, image("logo.jpg", "image/jpeg"));
    expect(await within(main).findByRole("alert")).toHaveTextContent("logo.jpg");
    // More than the storage left: said at once, nothing sent.
    pick(main, image("big.png", "image/png", 6_000));
    expect(await within(main).findByText(/There isn't enough storage left for this/)).toBeInTheDocument();
    expect(uploadFile).not.toHaveBeenCalled();

    pick(main, image("logo.png", "image/png", 4_000));
    expect(await within(logos).findByRole("img", { name: "Main logo" })).toHaveAttribute(
      "src",
      expect.stringContaining("/v1/workspaces/w1/files/l1/content?variant=thumbnail"),
    );
    expect(uploadFile).toHaveBeenCalledExactlyOnceWith("w1", { kind: "logo", slot: "main" }, expect.objectContaining({ name: "logo.png" }));
    expect(within(logos).getByRole("button", { name: "Replace: Main logo" })).toBeInTheDocument();
    expect(within(logos).getByRole("button", { name: "Remove Main logo" })).toBeInTheDocument();
  });

  it("an empty kit starts with the logo alone, and its colours and fonts are set from it in one call", async () => {
    let brand: object = empty;
    const logo = file({ id: "l1", kind: "logo", name: "logo.png", mimeType: "image/png", logoSlot: "uploaded" });
    const requests = mockApi({
      [`GET ${BRAND}`]: () => ok(brand),
      [`POST ${BRAND}/identity/from-logo`]: () => {
        brand = { ...empty, fonts: { heading: "Cairo", body: "Tajawal" }, logos: { uploaded: logo, main: null, dark: null }, colors: [{ id: "c1", hex: "#1A2B3C", name: null, role: "main" }] };
        return ok({ colors: "set", fonts: "saved", suggestion: { heading: "Cairo", body: "Tajawal" }, credits: 1 });
      },
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
      "GET /v1/me": () => ok({}),
    });
    uploadFile.mockImplementation(async () => {
      brand = { ...empty, logos: { uploaded: logo, main: null, dark: null } };
      return logo as service.WorkspaceFile;
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    // Only the logo: no section yet.
    const start = await screen.findByRole("group", { name: "Add your logo" });
    expect(screen.queryByRole("region", { name: "Colours" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Fonts" })).not.toBeInTheDocument();

    pick(start, image("logo.png", "image/png"));
    expect(await screen.findByText("Your colours are set from your logo.")).toBeInTheDocument();
    expect(screen.getByText("Your fonts are chosen to suit it. Read them below and change them if you like.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use these fonts" })).not.toBeInTheDocument();
    expect(uploadFile).toHaveBeenCalledExactlyOnceWith("w1", { kind: "logo", slot: "uploaded" }, expect.objectContaining({ name: "logo.png" }));
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
    // The upload fills neither of the brand's two logos.
    expect(within(card("Logos")).queryByRole("button", { name: "Replace: Main logo" })).not.toBeInTheDocument();
    // The whole kit is there to read and change.
    expect(within(card("Colours")).getByText("#1A2B3C")).toBeInTheDocument();
    expect(within(card("Fonts")).getByText("Cairo")).toBeInTheDocument();
  });

  it("a logo no colour can be read from is kept, and says what to do when fonts are skipped too", async () => {
    let brand: object = empty;
    const logo = file({ id: "l1", kind: "logo", name: "logo.png", mimeType: "image/png", logoSlot: "uploaded" });
    mockApi({
      [`GET ${BRAND}`]: () => ok(brand),
      [`POST ${BRAND}/identity/from-logo`]: () => ok({ colors: "unreadable", fonts: "no_credits", suggestion: null, credits: 0 }),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
    });
    uploadFile.mockImplementation(async () => {
      brand = { ...empty, logos: { uploaded: logo, main: null, dark: null } };
      return logo as service.WorkspaceFile;
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    pick(await screen.findByRole("group", { name: "Add your logo" }), image("logo.png", "image/png"));
    expect(await screen.findByText("We couldn't read colours from this logo. Add them yourself below.")).toBeInTheDocument();
    expect(screen.getByText("Fonts were skipped: there are no AI credits left. Choose them below.")).toBeInTheDocument();
    expect(within(card("Colours")).getByText("No colours yet.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Your logo now" })).toBeInTheDocument();
  });

  it("says why the API refused an upload", async () => {
    mockApi({
      [`GET ${BRAND}`]: () => ok(empty),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
    });
    uploadFile.mockRejectedValue(new ApiError(403, "storage_full", "test-request-1"));
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    await byHand();
    const photos = await screen.findByRole("region", { name: "Photos" });
    pick(photos, image("tote.jpg", "image/jpeg"));
    expect(await within(photos).findByRole("alert")).toBeInTheDocument();
    expect(within(photos).queryByText(/There isn't enough storage left for this/)).not.toBeInTheDocument();
  });

  it("a photo's form waits for the products: when they cannot be read it says so and saves nothing, so a product is never cleared", async () => {
    let briefFails = true;
    const requests = mockApi({
      [`GET ${BRAND}`]: () => ok(empty),
      [`GET ${FILES}`]: () => ok(page([file({ photoLabel: "team", productId: "p1" })])),
      [`GET ${BRIEF}`]: () => (briefFails ? apiError(403, "account_suspended") : ok(brief)),
      [`PATCH ${FILES}/f1`]: () => ok(file({ photoLabel: "team", productId: "p1" })),
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    await byHand();
    const photos = await screen.findByRole("region", { name: "Photos" });
    fireEvent.click(await within(photos).findByRole("button", { name: "Edit tote.jpg" }));
    expect(await within(photos).findByText("We couldn't open your products. Try again.")).toBeInTheDocument();
    expect(within(photos).queryByRole("button", { name: "Save" })).not.toBeInTheDocument();

    briefFails = false;
    fireEvent.click(within(photos).getByRole("button", { name: /again/i }));
    // The form opens with the photo's product, and sends it back untouched.
    expect(await within(photos).findByRole("combobox", { name: "Product" })).toHaveTextContent("Classic tote");
    fireEvent.click(within(photos).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((request) => request.method === "PATCH")).toBe(true));
    expect(await requests.find((request) => request.method === "PATCH")!.json()).toEqual({ label: "team", productId: "p1" });
  });

  it("labels a photo and links it to a product, then removes it after asking", async () => {
    let photo = file({});
    let items: object[] = [photo];
    const requests = mockApi({
      [`GET ${BRAND}`]: () => ok(empty),
      [`GET ${FILES}`]: () => ok(page(items)),
      [`GET ${BRIEF}`]: () => ok(brief),
      [`PATCH ${FILES}/f1`]: async (request) => {
        const body = await request.json();
        photo = file({ photoLabel: body.label, productId: body.productId });
        items = [photo];
        return ok(photo);
      },
      [`DELETE ${FILES}/f1`]: () => {
        items = [];
        return { status: 204 };
      },
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    await byHand();
    const photos = await screen.findByRole("region", { name: "Photos" });
    expect(await within(photos).findByRole("img", { name: "tote.jpg" })).toBeInTheDocument();
    expect(within(photos).getByText("Not labelled")).toBeInTheDocument();
    // The list is narrowed to photos.
    expect(new URL(requests.find((request) => new URL(request.url).pathname === FILES)!.url).searchParams.get("kind")).toBe("photo");

    fireEvent.click(within(photos).getByRole("button", { name: "Edit tote.jpg" }));
    await choose("What it shows", "Product");
    await choose("Product", "Classic tote");
    fireEvent.click(within(photos).getByRole("button", { name: "Save" }));
    expect(await within(photos).findByText("Classic tote")).toBeInTheDocument();
    expect(await requests.find((request) => request.method === "PATCH")!.json()).toEqual({ label: "product", productId: "p1" });

    fireEvent.click(within(photos).getByRole("button", { name: "Remove tote.jpg" }));
    const dialog = await screen.findByRole("dialog", { name: "Remove this file?" });
    expect(dialog).toHaveTextContent("tote.jpg is deleted for good");
    expect(requests.some((request) => request.method === "DELETE")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove file" }));
    expect(await within(photos).findByText("No photos yet.")).toBeInTheDocument();
  });

  it("a member reads the brand and changes nothing", async () => {
    const logo = file({ id: "l1", kind: "logo", name: "logo.png", logoSlot: "main" });
    mockApi({
      [`GET ${BRAND}`]: () => ok({ ...empty, colors: [navy], fonts: { heading: "Cairo", body: null }, logos: { main: logo, dark: null }, canEdit: false }),
      [`GET ${FILES}`]: () => ok({ ...page([file({})]), canManage: false }),
      [`GET ${BRIEF}`]: () => ok(brief),
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    expect(await screen.findByText(/The account's owner and admins can change it/)).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: "tote.jpg" })).toBeInTheDocument();
    expect(screen.getByText("Deep navy")).toBeInTheDocument();
    expect(screen.getByText("No logo here yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit|Remove|Replace|Add a colour|browse/i })).not.toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it("says so when the brand could not be read, and reads again", async () => {
    let fail = true;
    mockApi({
      [`GET ${BRAND}`]: () => (fail ? apiError(500, "internal_error") : ok(empty)),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    expect(await screen.findByText("We couldn't open this workspace's brand. Try again.", {}, { timeout: 5_000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Your brand" })).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({
      [`GET ${BRAND}`]: () => ok({ ...empty, colors: [navy] }),
      [`GET ${FILES}`]: () => ok(page([])),
      [`GET ${BRIEF}`]: () => ok(brief),
    });
    renderWithApp(<BrandPage workspaceId="w1" leftBytes={null} />);
    expect(await screen.findByRole("heading", { name: "علامتك" })).toBeInTheDocument();
    expect(within(card("الألوان")).getByText("أساسي")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ضيف لون" })).toBeInTheDocument();
  });
});
