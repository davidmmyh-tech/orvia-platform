import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { FilesPage } from "./files.page";

// No file is parsed here: a loaded model stands in, and what is saved is looked at.
const loadModel = vi.hoisted(() => vi.fn());
const saveBlob = vi.hoisted(() => vi.fn());
vi.mock("@/lib/model/load-model", () => ({ modelQuery: (url: string) => ({ queryKey: ["model", url], queryFn: () => loadModel(url) as Promise<unknown>, retry: false, staleTime: Number.POSITIVE_INFINITY }) }));
vi.mock("@/lib/model/model-export", async (original) => ({ ...(await original<typeof import("@/lib/model/model-export")>()), saveBlob }));

const FILES = "/v1/workspaces/w1/files";
const BRIEF = "/v1/workspaces/w1/brief";
const brief = (products: object[] = []) => ok({ products });
const file = (id: string, extra: object = {}) => ({
  id,
  kind: "photo",
  name: `${id}.jpg`,
  description: null,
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
  expiresAt: null,
  ...extra,
});
const page = (items: object[], extra: object = {}) => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 24,
  workspaceBytes: items.length * 2 * 1024 * 1024,
  canManage: true,
  ...extra,
});

describe("FilesPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("says when a made file is deleted, and saves it; a refusal for space shows and the file stays", async () => {
    let design = file("design", { kind: "generated_design", name: null, uploadedByName: null, expiresAt: "2026-01-09T09:00:00.000Z" });
    let full = true;
    const requests = mockApi({
      [`GET ${FILES}`]: () => ok(page([design, file("tote")])),
      [`POST ${FILES}/design/keep`]: () => {
        if (full) return apiError(403, "storage_full");
        design = { ...design, expiresAt: null };
        return ok(design);
      },
    });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    const row = (await screen.findAllByRole("listitem"))[0]!;
    expect(within(row).getByText("Deleted on Jan 9, 2026 unless saved")).toBeInTheDocument();
    // Only a made file that waits has the button.
    expect(screen.getAllByRole("button", { name: /^Save / })).toHaveLength(1);

    fireEvent.click(within(row).getByRole("button", { name: "Save Unnamed file" }));
    expect(await within(row).findByRole("alert")).toBeInTheDocument();
    expect(within(row).getByText("Deleted on Jan 9, 2026 unless saved")).toBeInTheDocument();

    full = false;
    fireEvent.click(within(row).getByRole("button", { name: "Save Unnamed file" }));
    await waitFor(() => expect(screen.queryByText("Deleted on Jan 9, 2026 unless saved")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /^Save / })).not.toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(2);
  });

  it("someone who cannot manage files sees the date and no Save", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(page([file("design", { kind: "generated_design", expiresAt: "2026-01-09T09:00:00.000Z" })], { canManage: false })) });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(await screen.findByText("Deleted on Jan 9, 2026 unless saved")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Save / })).not.toBeInTheDocument();
  });

  it("lists every file with its size, and removes one after asking", async () => {
    let items = [file("tote"), file("logo", { kind: "logo", name: null, logoSlot: "main" })];
    let fail = true;
    const requests = mockApi({
      [`GET ${FILES}`]: () => ok(page(items)),
      [`DELETE ${FILES}/tote`]: () => {
        if (fail) return apiError(503, "storage_unavailable");
        items = items.slice(1);
        return { status: 204 };
      },
    });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(await screen.findByRole("heading", { name: "Files" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("This workspace uses 4 MB.");
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("tote.jpg");
    expect(rows[0]).toHaveTextContent("2 MB");
    expect(rows[0]).toHaveTextContent("Added by Test Owner");
    expect(within(rows[1]!).getByText("Unnamed file")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Logo")).toBeInTheDocument();
    // The file itself, as a download.
    expect(screen.getByRole("link", { name: "Download tote.jpg" })).toHaveAttribute(
      "href",
      expect.stringMatching(/\/v1\/workspaces\/w1\/files\/tote\/content\?download=1$/),
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove tote.jpg" }));
    const dialog = await screen.findByRole("dialog", { name: "Remove this file?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove file" }));
    // It could not be removed: the dialog stays and says so.
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove file" }));
    expect(await screen.findByRole("status")).toHaveTextContent("This workspace uses 2 MB.");
    expect(screen.queryByText("tote.jpg")).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method === "DELETE")).toHaveLength(2);
  });

  it("a video shows its poster and its length, and plays in a dialog; one that cannot be played says so", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(page([file("clip", { kind: "generated_video", name: "Tote in the rain", mimeType: "video/mp4", width: 720, height: 1280, durationMs: 65_000, hasThumbnail: true }), file("old", { kind: "generated_video", name: null, mimeType: "video/mp4", durationMs: null, hasThumbnail: false })])) });
    await renderWithRouter(<FilesPage workspaceId="w1" />);

    const play = await screen.findByRole("button", { name: "Play Tote in the rain, 1:05" });
    // Its poster is the file's smaller version; the video itself is not asked for until it is opened.
    expect(play.querySelector("img")).toHaveAttribute("src", expect.stringContaining("/files/clip/content?variant=thumbnail"));
    expect(document.querySelector("video")).toBeNull();
    // A video with no length known and no poster still plays.
    expect(screen.getByRole("button", { name: "Play Unnamed file" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download Tote in the rain" })).toHaveAttribute("href", expect.stringContaining("/files/clip/content?download=1"));

    fireEvent.click(play);
    const dialog = await screen.findByRole("dialog", { name: "Tote in the rain" });
    const video = dialog.querySelector("video")!;
    expect(video).toHaveAttribute("src", expect.stringMatching(/\/files\/clip\/content$/));
    expect(video).toHaveAttribute("poster", expect.stringContaining("/files/clip/content?variant=thumbnail"));
    expect(video).toHaveAttribute("controls");
    expect(video).toHaveAttribute("preload", "metadata");

    fireEvent.error(video);
    expect(await within(dialog).findByText("We couldn't play this video. Try again.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
    expect(dialog.querySelector("video")).not.toBeNull();
  });

  it("a 3D model is viewed and downloaded in the format chosen; a picture has its one download", async () => {
    const { Group } = await import("three");
    loadModel.mockResolvedValue({ scene: new Group(), bytes: new Uint8Array([103, 108, 84, 70]).buffer });
    mockApi({ [`GET ${FILES}`]: () => ok(page([file("jar", { kind: "generated_model", name: "Candle jar", mimeType: "model/gltf-binary", hasThumbnail: false }), file("tote")])) });
    await renderWithRouter(<FilesPage workspaceId="w1" />);

    expect(await screen.findByRole("link", { name: "Download tote.jpg" })).toHaveAttribute("href", expect.stringContaining("/files/tote/content?download=1"));
    expect(screen.getByText("3D model")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View Candle jar in 3D" })).toBeInTheDocument();

    const menu = screen.getByRole("button", { name: "Download Candle jar" });
    fireEvent.keyDown(menu, { key: "Enter" });
    const formats = await screen.findAllByRole("menuitem");
    expect(formats.map((item) => item.querySelector("span")?.textContent)).toEqual(["glb", "usdz", "obj", "stl", "ply"]);
    expect(within(formats[3]!).getByText("The shape only. For 3D printing.")).toBeInTheDocument();
    fireEvent.click(formats[3]!);
    await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1));
    expect(saveBlob.mock.calls[0]![1]).toBe("Candle-jar.stl");
    expect((saveBlob.mock.calls[0]![0] as Blob).type).toBe("model/stl");
    expect(loadModel.mock.calls[0]![0]).toContain("/v1/workspaces/w1/files/jar/content");

    // A model that cannot be read says so, by the button.
    loadModel.mockRejectedValue(new Error("gone"));
    const { queryClient } = await import("@/lib/api");
    queryClient.removeQueries({ queryKey: ["model"] });
    fireEvent.keyDown(menu, { key: "Enter" });
    fireEvent.click((await screen.findAllByRole("menuitem"))[0]!);
    expect(await screen.findByText("The download did not work. Try again.")).toBeInTheDocument();
  });

  it("a file's name and description are edited one file at a time; a refusal stays in the dialog with what was typed", async () => {
    let tote = file("tote", { description: "On a white table." });
    let fail = true;
    const requests = mockApi({
      [`GET ${FILES}`]: () => ok(page([tote, file("logo", { kind: "logo", name: null })])),
      [`GET ${BRIEF}`]: () => brief(),
      [`PATCH ${FILES}/tote`]: async (request) => {
        if (fail) return apiError(403, "files_closed");
        tote = { ...tote, ...((await request.json()) as object) };
        return ok(tote);
      },
    });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    const card = (await screen.findAllByRole("listitem"))[0]!;
    expect(within(card).getByText("On a white table.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit tote.jpg" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit file" });
    // It opens with the file as it is.
    expect(await within(dialog).findByLabelText("Name")).toHaveValue("tote.jpg");
    expect(within(dialog).getByLabelText("Description")).toHaveValue("On a white table.");
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "  Classic tote  " } });
    fireEvent.change(within(dialog).getByLabelText("Description"), { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Name")).toHaveValue("  Classic tote  ");

    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // Trimmed, and an empty description clears it.
    const sent = requests.filter((request) => request.method === "PATCH");
    expect(sent).toHaveLength(2);
    expect(await screen.findByText("Classic tote")).toBeInTheDocument();
    expect(screen.queryByText("On a white table.")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download Classic tote" })).toBeInTheDocument();
  });

  it("a name or description that is too long is said under its field, and nothing is sent", async () => {
    const requests = mockApi({ [`GET ${FILES}`]: () => ok(page([file("tote")])), [`GET ${BRIEF}`]: () => brief() });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit tote.jpg" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit file" });
    fireEvent.change(await within(dialog).findByLabelText("Description"), { target: { value: "d".repeat(501) } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(within(dialog).getByLabelText("Description")).toHaveAttribute("aria-invalid", "true"));
    expect(requests.filter((request) => request.method === "PATCH")).toHaveLength(0);
  });

  it("a photo's label and product are chosen in the same dialog; a product that is gone reads as none", async () => {
    let tote: object = file("tote", { photoLabel: "team", productId: "gone" });
    const bodies: object[] = [];
    mockApi({
      [`GET ${FILES}`]: () => ok(page([tote])),
      [`GET ${BRIEF}`]: () => brief([{ id: "p1", name: "Classic tote" }, { id: "p2", name: "Candle" }]),
      [`PATCH ${FILES}/tote`]: async (request) => {
        bodies.push((await request.json()) as object);
        tote = { ...tote, photoLabel: "product", productId: "p1" };
        return ok(tote);
      },
    });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit tote.jpg" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit file" });
    const label = await within(dialog).findByRole("combobox", { name: "What it shows" });
    expect(label).toHaveTextContent("Team");
    expect(within(dialog).getByRole("combobox", { name: "Product" })).toHaveTextContent("No product");

    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // What was not touched is sent as it stood; the product that is gone is cleared.
    expect(bodies).toEqual([{ name: "tote.jpg", description: null, label: "team", productId: null }]);
  });

  it("a file that is not a photo has no label or product, and sends none; the products that cannot be read are said, with a way to try again", async () => {
    let briefFails = true;
    const bodies: object[] = [];
    mockApi({
      [`GET ${FILES}`]: () => ok(page([file("logo", { kind: "logo", name: "logo.png" }), file("tote")])),
      [`GET ${BRIEF}`]: () => (briefFails ? apiError(403, "account_suspended") : brief()),
      [`PATCH ${FILES}/logo`]: async (request) => {
        bodies.push((await request.json()) as object);
        return ok(file("logo", { kind: "logo", name: "Main logo" }));
      },
    });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit logo.png" }));
    let dialog = await screen.findByRole("dialog", { name: "Edit file" });
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Main logo" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(bodies).toEqual([{ name: "Main logo", description: null }]);

    fireEvent.click(screen.getByRole("button", { name: "Edit tote.jpg" }));
    dialog = await screen.findByRole("dialog", { name: "Edit file" });
    expect(await within(dialog).findByText("We couldn't open your products. Try again.")).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Name")).not.toBeInTheDocument();
    briefFails = false;
    fireEvent.click(within(dialog).getByRole("button", { name: /again/i }));
    expect(await within(dialog).findByLabelText("Name")).toHaveValue("tote.jpg");
  });

  it("a picture opens large when pressed, the file itself and not its thumbnail; one that cannot be read says so", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(page([file("tote", { description: "On a white table." }), file("jar", { kind: "generated_model", name: "Candle jar", hasThumbnail: false })])) });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    fireEvent.click(await screen.findByRole("button", { name: "View tote.jpg larger" }));
    const dialog = await screen.findByRole("dialog", { name: "tote.jpg" });
    expect(within(dialog).getByText("On a white table.")).toBeInTheDocument();
    const picture = within(dialog).getByRole("img", { name: "tote.jpg" });
    expect(picture.getAttribute("src")).toMatch(/\/v1\/workspaces\/w1\/files\/tote\/content$/);
    // Its room is kept before it arrives.
    expect(picture).toHaveAttribute("width", "800");

    fireEvent.error(picture);
    expect(await within(dialog).findByText("We couldn't open this picture. Try again.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /again/i }));
    expect(within(dialog).getByRole("img", { name: "tote.jpg" })).toBeInTheDocument();
    // A 3D model has its own viewer.
    expect(screen.queryByRole("button", { name: "View Candle jar larger" })).not.toBeInTheDocument();
  });

  it("while the files load a loader shows; a failure says so and tries again", async () => {
    let fail = true;
    mockApi({ [`GET ${FILES}`]: () => (fail ? apiError(500, "internal_error") : ok(page([file("tote")]))) });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    // The read is tried once more before it gives up.
    expect(await screen.findByText("We couldn't open this workspace's files. Try again.", {}, { timeout: 5_000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: /again/i }));
    expect(await screen.findByText("tote.jpg")).toBeInTheDocument();
  });

  it("a member sees the files and cannot edit or remove them", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(page([file("tote", { description: "On a white table." })], { canManage: false })) });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(await screen.findByText("tote.jpg")).toBeInTheDocument();
    expect(screen.getByText("On a white table.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download tote.jpg" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit/ })).not.toBeInTheDocument();
  });

  it("with no files, points to the brand page", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(page([])) });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(await screen.findByText("No files yet. Add your logos and photos on Your brand.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Your brand" })).toHaveAttribute("href", "/w/w1/brand");
  });

  it("moves through the pages", async () => {
    const requests = mockApi({
      [`GET ${FILES}`]: (request) => {
        const number = Number(new URL(request.url).searchParams.get("page") ?? 1);
        return ok(page([file(`photo-${number}`)], { total: 50, page: number }));
      },
    });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(await screen.findByText("photo-1.jpg")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("photo-2.jpg")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(new URL(requests.at(-1)!.url).searchParams.get("page")).toBe("2");
  });
});
