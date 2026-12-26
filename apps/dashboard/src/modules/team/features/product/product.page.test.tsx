import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { ProductPage } from "./product.page";

const base = "/v1/workspaces/w1/team";
const outputs = `${base}/roles/product/outputs`;
const options = (model3d: object = {}) => ok({ shots: { available: true, maxPhotos: 4, recommendedPhotos: 4 }, model3d: { available: true, maxPhotos: 6, recommendedPhotos: 4, ...model3d } });
const DRAFT = { id: "d1", version: 1, text: "", fileId: "m1", pageId: null, preview: true, pictures: [], posts: [], createdAt: "2026-01-12T09:00:00.000Z" };
/** A 3D model asked for from one photo, its preview waiting for review. */
const asked = (extra: object = {}) => ({ taskId: "p1", role: "product", campaignId: null, campaignTitle: null, chatId: null, approvedAutomatically: false, what: "", status: "in_review", error: null, changeNote: null, changePicture: null, make: "model3d", sourceFileIds: ["s1"], cleanFileIds: ["c1"], videoFrom: null, scenes: null, sceneFileId: null, faceFileIds: [], full: false, draft: DRAFT, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });

// jsdom draws no 3D: the stage says so, and everything around it is the same.
const page = () => renderWithRouter(<ProductPage workspaceId="w1" leftBytes={null} />, "/w/w1/team/product");
const review = async (name: RegExp | string) => {
  fireEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("dialog", { name: "The Product designer's draft" });
};

/** docs/features/team-roles.md, The product studio */
describe("ProductPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("is the Product designer's own page: it asks for a 3D model and nothing else, and a model needs a photo", async () => {
    const sent: object[] = [];
    mockApi({
      [`GET ${base}/product-work/options`]: () => options(),
      [`GET ${outputs}`]: () => ok({ outputs: [] }),
      [`POST ${base}/product-work`]: async (request) => {
        sent.push((await request.json()) as object);
        return ok(asked({ status: "queued", draft: null }), 201);
      },
    });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "Product studio" })).toBeInTheDocument();
    expect(screen.getByText(/For pictures of a product, ask in the Team chat: your Designer makes them\./)).toBeInTheDocument();
    expect(await screen.findByText("Nothing yet. Add photos of a product and ask for its 3D model.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your team" })).toHaveAttribute("href", "/w/w1/team");
    // No choice of what to make, and nothing to describe: pictures are the Designer's, and a model starts from photos.
    expect(await screen.findByText(/4 photos work best, up to 6\./)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText(/The preview uses few credits/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ask the Product designer" }));
    expect(await screen.findByText("Add at least one photo of the product.")).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it("says how many photos the model in use takes, and when it cannot be made now", async () => {
    mockApi({ [`GET ${base}/product-work/options`]: () => options({ available: false, maxPhotos: 1, recommendedPhotos: 1 }), [`GET ${outputs}`]: () => ok({ outputs: [] }) });
    await page();
    expect(await screen.findByText(/One clear photo of the product, alone and whole\./)).toBeInTheDocument();
    expect(screen.getByText("This can't be made right now. You can still ask: it starts by itself when it can.")).toBeInTheDocument();
  });

  it("lists every model with where it stands; a preview opens in a window to try again with a note", async () => {
    const calls: [string, object][] = [];
    let now: object = asked();
    const answer = (path: string, next: object) => async (request: Request) => {
      calls.push([path, (await request.json().catch(() => ({}))) as object]);
      now = asked(next);
      return ok(now);
    };
    mockApi({
      [`GET ${base}/product-work/options`]: () => options(),
      [`GET ${outputs}`]: () => ok({ outputs: [now, asked({ taskId: "p2", status: "queued", full: true, draft: null })] }),
      [`GET ${base}/tasks/p1`]: () => ok(now),
      [`POST ${base}/tasks/p1/again`]: answer("again", { status: "changes_requested", changeNote: "Without the price tag" }),
    });
    await page();
    const list = await screen.findByRole("list", { name: "Your requests" });
    expect(within(list).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Open 3D model: Preview ready", "Open 3D model: Making the full model"]);

    const dialog = await review("Open 3D model: Preview ready");
    expect(await within(dialog).findByText(/A quick preview to check the shape.*it is not saved to your files/)).toBeInTheDocument();
    // What the model is made from: the product alone, taken out of the photo.
    expect(within(dialog).getByRole("list", { name: "The product, as it is modelled" })).toBeInTheDocument();
    expect(within(dialog).getByRole("list", { name: "Product photos (1)" })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Try another preview" }));
    fireEvent.change(within(dialog).getByLabelText("What should change? (optional)"), { target: { value: "Without the price tag" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Make another preview" }));
    await waitFor(() => expect(calls).toEqual([["again", { note: "Without the price tag" }]]));
    expect(await within(dialog).findByText("Changes requested")).toBeInTheDocument();
  });

  it("approving a preview makes the full model; the full model is kept, and a refusal says why", async () => {
    const calls: string[] = [];
    let now: object = asked();
    mockApi({
      [`GET ${base}/product-work/options`]: () => options(),
      [`GET ${outputs}`]: () => ok({ outputs: [now] }),
      [`GET ${base}/tasks/p1`]: () => ok(now),
      [`POST ${base}/tasks/p1/approve`]: () => {
        calls.push("approve");
        now = asked({ status: "queued", full: true });
        return ok(now);
      },
    });
    await page();
    const dialog = await review("Open 3D model: Preview ready");
    fireEvent.click(await within(dialog).findByRole("button", { name: "Make the full model: 3D model" }));
    await waitFor(() => expect(calls).toEqual(["approve"]));
    expect(await within(dialog).findByText("Making the full model")).toBeInTheDocument();
  });

  it("offers to keep the full model, and says why when keeping is refused", async () => {
    const full = asked({ full: true, draft: { ...DRAFT, version: 2, preview: false } });
    mockApi({ [`GET ${base}/product-work/options`]: () => options(), [`GET ${outputs}`]: () => ok({ outputs: [full] }), [`GET ${base}/tasks/p1`]: () => ok(full), [`POST ${base}/tasks/p1/approve`]: () => apiError(403, "forbidden") });
    await page();
    const dialog = await review("Open 3D model: Full model ready");
    expect(await within(dialog).findByText(/Keep it to save it to Files, where you download it as GLB, USDZ, OBJ, STL or PLY\./)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep: 3D model" }));
    expect(await within(dialog).findByText("You don't have access to this.")).toBeInTheDocument();
  });

  it("says when the requests did not load, and reads them again on request", async () => {
    let fail = true;
    mockApi({ [`GET ${base}/product-work/options`]: () => options(), [`GET ${outputs}`]: () => (fail ? apiError(403, "forbidden") : ok({ outputs: [] })) });
    await page();
    expect(await screen.findByText("The work did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Nothing yet. Add photos of a product and ask for its 3D model.")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}/product-work/options`]: () => options(), [`GET ${outputs}`]: () => ok({ outputs: [asked()] }) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "استوديو المنتجات" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "افتح نموذج ثلاثي الأبعاد: المعاينة جاهزة" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "اطلب من مصمم المنتجات" })).toBeInTheDocument();
  });
});
