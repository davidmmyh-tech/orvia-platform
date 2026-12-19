import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { ProductPage } from "./product.page";

const base = "/v1/workspaces/w1/team";
const outputs = `${base}/roles/product/outputs`;
const options = (model3d: object = {}) => ok({ shots: { available: true, maxPhotos: 4, recommendedPhotos: 4 }, model3d: { available: true, maxPhotos: 6, recommendedPhotos: 4, ...model3d }, model3dFromWords: true });
const DRAFT = { version: 1, text: "", fileId: "m1", preview: true, pictures: [], createdAt: "2026-01-12T09:00:00.000Z" };
/** A 3D model asked for from one photo, its preview waiting for review. */
const asked = (extra: object = {}) => ({ taskId: "p1", role: "product", campaignId: null, campaignTitle: null, what: "A round glass candle jar", status: "in_review", error: null, changeNote: null, changePicture: null, make: "model3d", sourceFileIds: ["s1"], cleanFileIds: ["c1"], full: false, draft: DRAFT, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });

// jsdom draws no 3D: the stage says so, and everything around it is the same.
const page = () => renderWithRouter(<ProductPage workspaceId="w1" leftBytes={null} />, "/w/w1/team/product");
const review = async (name: RegExp | string) => {
  fireEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("dialog", { name: "The Product designer's draft" });
};

describe("ProductPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("asks for a 3D model in words from the page, and the request joins the list", async () => {
    const sent: object[] = [];
    let list: object[] = [];
    mockApi({
      [`GET ${base}/product-work/options`]: () => options(),
      [`GET ${outputs}`]: () => ok({ outputs: list }),
      [`POST ${base}/product-work`]: async (request) => {
        sent.push((await request.json()) as object);
        list = [asked({ status: "queued", sourceFileIds: [], cleanFileIds: [], draft: null })];
        return ok(list[0], 201);
      },
    });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "Product studio" })).toBeInTheDocument();
    expect(await screen.findByText("Nothing yet. Ask for product shots or a 3D model.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your team" })).toHaveAttribute("href", "/w/w1/team");

    // Shots need a photo and the setting.
    fireEvent.click(await screen.findByRole("button", { name: "Ask the Product designer" }));
    expect(await screen.findByText("Add at least one photo of the product.")).toBeInTheDocument();
    expect(sent).toEqual([]);

    // A 3D model takes up to six, or the product in words.
    fireEvent.click(screen.getByRole("radio", { name: "3D model" }));
    expect(screen.getByText(/4 photos work best, up to 6\. With no photo, describe the product below/)).toBeInTheDocument();
    expect(screen.getByText(/The preview uses few credits/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("The product, in words"), { target: { value: "A round glass candle jar" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask the Product designer" }));
    await waitFor(() => expect(sent).toEqual([{ make: "model3d", fileIds: [], note: "A round glass candle jar" }]));

    expect(await screen.findByText("Asked. It is in your requests, and opens for review when it is ready.")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Open 3D model: Queued" })).toBeInTheDocument();
    // The form is ready for the next one.
    expect(screen.getByLabelText("The product, in words")).toHaveValue("");
  });

  it("says how many photos the model in use takes, and when it cannot be made now", async () => {
    mockApi({ [`GET ${base}/product-work/options`]: () => options({ available: false, maxPhotos: 1, recommendedPhotos: 1 }), [`GET ${outputs}`]: () => ok({ outputs: [] }) });
    await page();
    fireEvent.click(await screen.findByRole("radio", { name: "3D model" }));
    expect(screen.getByText(/One clear photo of the product, alone and whole\./)).toBeInTheDocument();
    expect(screen.getByText("This can't be made right now. You can still ask: it starts by itself when it can.")).toBeInTheDocument();
  });

  it("lists every request with where it stands; a preview opens in a window to approve, try again with a note, or discard", async () => {
    const calls: [string, object][] = [];
    let now: object = asked();
    const answer = (path: string, next: object) => async (request: Request) => {
      calls.push([path, (await request.json().catch(() => ({}))) as object]);
      now = asked(next);
      return ok(now);
    };
    mockApi({
      [`GET ${base}/product-work/options`]: () => options(),
      [`GET ${outputs}`]: () => ok({ outputs: [now, asked({ taskId: "p2", make: "shots", what: "On a marble counter", status: "approved", draft: { ...DRAFT, preview: false, fileId: "f1", pictures: [{ fileId: "f1", format: "square", forPosts: [] }] } })] }),
      [`GET ${base}/tasks/p1`]: () => ok(now),
      [`POST ${base}/tasks/p1/approve`]: answer("approve", { status: "queued", full: true }),
      [`POST ${base}/tasks/p1/again`]: answer("again", { status: "changes_requested", changeNote: "Without the price tag" }),
      [`POST ${base}/tasks/p1/discard`]: answer("discard", { status: "cancelled" }),
    });
    await page();
    const list = await screen.findByRole("list", { name: "Your requests" });
    expect(within(list).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Open 3D model: Preview ready", "Open Product shots: Approved"]);

    const dialog = await review("Open 3D model: Preview ready");
    expect(await within(dialog).findByText(/A quick preview to check the shape.*it is not saved to your files/)).toBeInTheDocument();
    // What the model is made from: the product alone, taken out of the photo.
    expect(within(dialog).getByRole("list", { name: "The product, as it is modelled" })).toBeInTheDocument();
    expect(within(dialog).getByRole("list", { name: "Product photos (1)" })).toBeInTheDocument();
    // No download here: that is the Files page's.
    expect(within(dialog).queryByRole("button", { name: /Download/ })).not.toBeInTheDocument();

    // Another preview takes a note, which may be empty.
    fireEvent.click(within(dialog).getByRole("button", { name: "Try another preview" }));
    fireEvent.change(within(dialog).getByLabelText("What should change? (optional)"), { target: { value: "Without the price tag" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Make another preview" }));
    await waitFor(() => expect(calls).toEqual([["again", { note: "Without the price tag" }]]));
    expect(await within(dialog).findByText("Changes requested")).toBeInTheDocument();
  });

  it("another preview may be asked with no note; approving a preview makes the full model, and it can be discarded", async () => {
    const calls: [string, object][] = [];
    let now: object = asked();
    const answer = (path: string, next: object) => async (request: Request) => {
      calls.push([path, (await request.json().catch(() => ({}))) as object]);
      now = asked(next);
      return ok(now);
    };
    mockApi({
      [`GET ${base}/product-work/options`]: () => options(),
      [`GET ${outputs}`]: () => ok({ outputs: [asked()] }),
      [`GET ${base}/tasks/p1`]: () => ok(now),
      [`POST ${base}/tasks/p1/approve`]: answer("approve", { status: "queued", full: true }),
      [`POST ${base}/tasks/p1/again`]: answer("again", {}),
      [`POST ${base}/tasks/p1/discard`]: answer("discard", { status: "cancelled" }),
    });
    await page();
    const dialog = await review("Open 3D model: Preview ready");
    fireEvent.click(await within(dialog).findByRole("button", { name: "Try another preview" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Make another preview" }));
    await waitFor(() => expect(calls).toEqual([["again", {}]]));

    fireEvent.click(await within(dialog).findByRole("button", { name: "Make the full model: 3D model" }));
    await waitFor(() => expect(calls[1]![0]).toBe("approve"));
    expect(await within(dialog).findByText("Making the full model")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /^Make the full model/ })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard: 3D model" }));
    await waitFor(() => expect(calls[2]![0]).toBe("discard"));
  });

  it("offers to keep the full model, and says why when keeping is refused", async () => {
    const full = asked({ full: true, draft: { ...DRAFT, version: 2, preview: false } });
    mockApi({ [`GET ${base}/product-work/options`]: () => options(), [`GET ${outputs}`]: () => ok({ outputs: [full] }), [`GET ${base}/tasks/p1`]: () => ok(full), [`POST ${base}/tasks/p1/approve`]: () => apiError(403, "forbidden") });
    await page();
    const dialog = await review("Open 3D model: Full model ready");
    expect(await within(dialog).findByText(/Keep it to save it to Files, where you download it as GLB, USDZ, OBJ, STL or PLY\./)).toBeInTheDocument();
    // A full model is made from the pictures alone: there is no note to send.
    expect(within(dialog).queryByRole("button", { name: /^Ask for changes|Try another preview/ })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep: 3D model" }));
    expect(await within(dialog).findByText("You don't have access to this.")).toBeInTheDocument();
  });

  it("shots open large one at a time, and are kept or sent back with a note; failed work is run again", async () => {
    const calls: string[] = [];
    const pictures = [
      { fileId: "f1", format: "square", forPosts: [] },
      { fileId: "f2", format: "square", forPosts: [] },
    ];
    const shots = asked({ make: "shots", what: "On a marble counter", cleanFileIds: [], draft: { ...DRAFT, fileId: "f1", preview: false, pictures } });
    const failed = asked({ taskId: "p2", status: "failed", error: "photo_missing", cleanFileIds: [], draft: null });
    mockApi({
      [`GET ${base}/product-work/options`]: () => options(),
      [`GET ${outputs}`]: () => ok({ outputs: [shots, failed] }),
      [`GET ${base}/tasks/p1`]: () => ok(shots),
      [`GET ${base}/tasks/p2`]: () => ok(failed),
      [`POST ${base}/tasks/p2/retry`]: () => {
        calls.push("retry");
        return ok({ ...failed, status: "queued", error: null });
      },
    });
    await page();
    const dialog = await review("Open Product shots: Needs review");
    expect(await within(dialog).findByRole("button", { name: "Keep: Product shots" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /^Ask for changes: Product shots/ })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Open Picture 1: Product shots" }));
    const viewer = await screen.findByRole("dialog", { name: "Picture 1: Product shots" });
    expect(within(viewer).getByText("Picture 1 of 2")).toBeInTheDocument();
    fireEvent.click(within(viewer).getByRole("button", { name: "Next" }));
    fireEvent.keyDown(await screen.findByRole("dialog", { name: "Picture 2: Product shots" }), { key: "ArrowRight" });
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Picture 1: Product shots" })).getByRole("button", { name: "Close" }));
    fireEvent.click(within(dialog).getAllByRole("button", { name: "Close" })[0]!);

    const broken = await review("Open 3D model: Failed");
    expect(await within(broken).findByText("The product's photos are no longer in your files. Discard this and ask again with new photos.")).toBeInTheDocument();
    fireEvent.click(within(broken).getByRole("button", { name: "Run task 3D model again" }));
    await waitFor(() => expect(calls).toEqual(["retry"]));
  });

  it("says when the requests did not load, and reads them again on request", async () => {
    let fail = true;
    mockApi({ [`GET ${base}/product-work/options`]: () => options(), [`GET ${outputs}`]: () => (fail ? apiError(403, "forbidden") : ok({ outputs: [] })) });
    await page();
    expect(await screen.findByText("The work did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Nothing yet. Ask for product shots or a 3D model.")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}/product-work/options`]: () => options(), [`GET ${outputs}`]: () => ok({ outputs: [asked()] }) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "استوديو المنتجات" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "افتح نموذج ثلاثي الأبعاد: المعاينة جاهزة" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("radio", { name: "نموذج ثلاثي الأبعاد" }));
    expect(screen.getByLabelText("المنتج بالكلمات")).toBeInTheDocument();
  });
});
