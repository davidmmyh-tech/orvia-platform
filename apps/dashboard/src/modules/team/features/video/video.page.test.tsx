import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { VideoPage } from "./video.page";

const base = "/v1/workspaces/w1/team";
const outputs = `${base}/roles/video/outputs`;
const files = "/v1/workspaces/w1/files";
const SHAPES = [
  { id: "tall", width: 720, height: 1280 },
  { id: "square", width: 960, height: 960 },
  { id: "wide", width: 1280, height: 720 },
];
const options = (extra: object = {}) => ok({ available: true, picturesMax: 6, secondsPerPicture: 5, product: { available: true, maxPhotos: 4, recommendedPhotos: 4, scenesDefault: 1, scenesMax: 3, secondsPerScene: 5 }, shapes: SHAPES, ...extra });
const flags = (ai_video = true) => ok({ agents: true, ai_video });
const file = (id: string) => ({ id, kind: "photo", name: `${id}.jpg`, mimeType: "image/jpeg", sizeBytes: 1000, width: 800, height: 600, durationMs: null, hasThumbnail: true, uploadedByName: "Test Owner", createdAt: "2026-01-10T09:00:00.000Z", expiresAt: null, logoSlot: null, photoLabel: null, productId: null });
const library = (...ids: string[]) => ok({ items: (ids.length > 0 ? ids : ["tote", "mug", "cap"]).map(file), total: ids.length || 3, page: 1, pageSize: 50, workspaceBytes: 0, canManage: true });
const DRAFT = { id: "d1", version: 1, text: "### Clip 1\nSteam rises from the cup. A slow push in.\n\n### Clip 2\nThe ribbon stirs. The camera stays still.", fileId: "v1", pageId: null, preview: false, pictures: [], posts: [], createdAt: "2026-01-12T09:00:00.000Z" };
const picture = (fileId: string, line = "") => ({ kind: "picture", fileId, picture: null, line });
const board = (scenes: object[], extra: object = {}) => ({ video: { shape: "tall", loop: false, note: "", scenes, ...extra } });
/** A video asked for in the studio as a storyboard of two pictures, waiting for review. */
const asked = (extra: object = {}) => ({ taskId: "t1", role: "video", campaignId: null, campaignTitle: null, chatId: null, approvedAutomatically: false, what: "", status: "in_review", error: null, changeNote: null, changePicture: null, make: "video", shape: "tall", sourceFileIds: ["tote", "mug"], cleanFileIds: [], brief: board([picture("tote"), picture("mug")]), direction: null, faceFileIds: [], full: false, draft: DRAFT, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });
const common = (extra: Parameters<typeof mockApi>[0] = {}): Parameters<typeof mockApi>[0] => ({ "GET /v1/flags": () => flags(), [`GET ${base}/video-work/options`]: () => options(), [`GET ${outputs}`]: () => ok({ outputs: [] }), [`GET ${files}`]: () => library(), ...extra });

const page = () => renderWithRouter(<VideoPage workspaceId="w1" leftBytes={null} />, "/w/w1/team/video");
/** Chooses pictures in the library, in the order given, for what `button` adds. */
const choose = async (button: string, ...names: string[]) => {
  fireEvent.click(await screen.findByRole("button", { name: button }));
  const dialog = await screen.findByRole("dialog", { name: /./ });
  for (const name of names) fireEvent.click(await within(dialog).findByRole("checkbox", { name }));
  fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(`^Add ${String(names.length)} picture`) }));
};
/** Adds picture scenes from the library, in the order given. */
const add = (...names: string[]) => choose("Add pictures", ...names);
/** The storyboard's rows, in the video's order; none while it has no scene. */
const scenes = () => Array.from(screen.queryByRole("list", { name: "Scenes" })?.children ?? []) as HTMLElement[];
/** Each picture scene by the file it starts from. */
const order = () => scenes().map((row) => /\/files\/(\w+)\//.exec(row.querySelector("a")?.getAttribute("href") ?? "")?.[1]);
const review = async (name: RegExp | string) => {
  fireEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("dialog", { name: "The Videographer's draft" });
};

/** docs/features/videos.md, Pages and Actions */
describe("VideoPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("is the Videographer's own page: a loader, then the ask with what a video takes, and nothing made yet", async () => {
    let release: () => void = () => undefined;
    const waiting = new Promise<void>((resolve) => (release = resolve));
    mockApi(
      common({
        [`GET ${base}/video-work/options`]: async () => {
          await waiting;
          return options();
        },
      }),
    );
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "Video studio" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your team" })).toHaveAttribute("href", "/w/w1/team");
    expect(await screen.findByText("Getting what a video can be made with")).toBeInTheDocument();
    expect(await screen.findByText("No video yet. Add scenes and ask for your first one.")).toBeInTheDocument();
    release();

    // A storyboard, empty: what a scene is, and the two ways to add one.
    expect(await screen.findByText("Each scene is one clip, in this order. Up to 6 pictures brought to life and 3 product scenes, mixed as you like.")).toBeInTheDocument();
    expect(scenes()).toEqual([]);
    expect(screen.getByRole("button", { name: "Add pictures" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Add a product scene" })).toBeEnabled();
    // The shapes offered, the first one chosen; how long it will be and what it uses, with no price.
    const shapes = within(screen.getByRole("radiogroup", { name: "Shape" })).getAllByRole("radio");
    expect(shapes.map((shape) => shape.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
    expect(screen.getByRole("radio", { name: /^Tall\s*9:16\s*Reels and stories$/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^Wide\s*16:9$/ })).toBeInTheDocument();
    // Not a loop until the person says so.
    expect(screen.getByRole("switch", { name: "A loop" })).not.toBeChecked();
    expect(screen.getByText("Each scene adds 5 seconds.")).toBeInTheDocument();
    expect(screen.getByText(/Credits are used when the video is made\./)).toBeInTheDocument();
    expect(screen.getByLabelText("For the whole video (optional)")).toHaveAttribute("maxlength", "300");
  });

  it("says when what a video takes did not load, and reads it again on request", async () => {
    let fail = true;
    mockApi(common({ [`GET ${base}/video-work/options`]: () => (fail ? apiError(403, "forbidden") : options()) }));
    await page();
    expect(await screen.findByText("This did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Ask the Videographer" })).toBeInTheDocument();
  });

  it("with videos switched off the notice takes the form's place, and the videos made stay", async () => {
    mockApi(common({ "GET /v1/flags": () => flags(false), [`GET ${outputs}`]: () => ok({ outputs: [asked({ status: "approved" })] }) }));
    await page();
    expect(await screen.findByText("Your team can't make videos yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Open Video: Approved" })).toBeInTheDocument();
  });

  it("says when a video cannot be made right now, and still takes the ask", async () => {
    mockApi(common({ [`GET ${base}/video-work/options`]: () => options({ available: false }) }));
    await page();
    expect(await screen.findByText("A video can't be made right now. You can still ask: it starts by itself when it can.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask the Videographer" })).toBeEnabled();
  });

  it("needs a scene; picture scenes are put in the video's order, each may say what happens, and the storyboard is sent as chosen", async () => {
    const sent: object[] = [];
    mockApi(
      common({
        [`POST ${base}/video-work`]: async (request) => {
          sent.push((await request.json()) as object);
          return ok(asked({ status: "queued", draft: null }), 201);
        },
      }),
    );
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Ask the Videographer" }));
    expect(await screen.findByText("Add at least one scene. A video always starts from a picture or a photo of the product.")).toBeInTheDocument();
    expect(sent).toEqual([]);

    await add("tote.jpg", "mug.jpg", "cap.jpg");
    await waitFor(() => expect(order()).toEqual(["tote", "mug", "cap"]));
    expect(scenes().map((row) => row.textContent)).toEqual(["1A picture brought to lifeThe picture says what moves", "2A picture brought to lifeThe picture says what moves", "3A picture brought to lifeThe picture says what moves"]);
    expect(screen.queryByText(/^Add at least one scene/)).not.toBeInTheDocument();
    expect(screen.getByText("Your video will be 15 seconds long.")).toBeInTheDocument();

    // The first cannot go earlier, the last cannot go later.
    expect(screen.getByRole("button", { name: "Move scene 1 earlier" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move scene 3 later" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Move scene 3 earlier" }));
    fireEvent.click(screen.getByRole("button", { name: "Move scene 1 later" }));
    expect(order()).toEqual(["cap", "tote", "mug"]);
    fireEvent.click(screen.getByRole("button", { name: "Remove scene 2" }));
    expect(order()).toEqual(["cap", "mug"]);
    expect(screen.getByText("Your video will be 10 seconds long.")).toBeInTheDocument();

    // One scene opens at a time, to say what happens in it.
    fireEvent.click(screen.getByRole("button", { name: "Edit scene 1" }));
    const open = screen.getByRole("group", { name: "A picture brought to life (1)" });
    expect(within(open).getByLabelText("What happens (optional)")).toHaveAttribute("maxlength", "200");
    fireEvent.change(within(open).getByLabelText("What happens (optional)"), { target: { value: "Steam rises" } });
    fireEvent.click(within(open).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("group", { name: "A picture brought to life (1)" })).not.toBeInTheDocument();
    expect(scenes()[0]).toHaveTextContent("Steam rises");

    fireEvent.click(screen.getByRole("radio", { name: /^Wide/ }));
    fireEvent.click(screen.getByRole("switch", { name: "A loop" }));
    fireEvent.change(screen.getByLabelText("For the whole video (optional)"), { target: { value: "Slow and calm" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask the Videographer" }));
    await waitFor(() => expect(sent).toEqual([{ shape: "wide", loop: true, note: "Slow and calm", scenes: [{ kind: "picture", fileId: "cap", line: "Steam rises" }, { kind: "picture", fileId: "mug" }], sound: { music: { on: false }, voice: { on: false } }, on: { logo: false } }]));
    // Asked: said in its place, and the storyboard is empty again, the shape kept.
    expect(await screen.findByText("Asked. It is in your videos, and opens for review when it is ready.")).toBeInTheDocument();
    expect(scenes()).toEqual([]);
    expect(screen.getByLabelText("For the whole video (optional)")).toHaveValue("");
    expect(screen.getByRole("switch", { name: "A loop" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: /^Wide/ })).toBeChecked();
  });

  it("a product scene is asked with photos of the product, a scene example and its setting; the next one starts with the same photos, and the length is said before asking", async () => {
    const sent: object[] = [];
    mockApi(
      common({
        [`POST ${base}/video-work`]: async (request) => {
          sent.push((await request.json()) as object);
          return ok(asked({ status: "queued", draft: null, sourceFileIds: ["tote"] }), 201);
        },
      }),
    );
    await page();
    // A scene is added as a row and opens: the product's photos first, and that the product is never made up.
    fireEvent.click(await screen.findByRole("button", { name: "Add a product scene" }));
    const open = screen.getByRole("group", { name: "The product in a scene (1)" });
    expect(within(open).getByText("Use photos of the product itself. It is shown exactly as your photos show it, never made up, and with no people in the video.")).toBeInTheDocument();
    expect(within(open).getByText("One picture of a scene you like. Your team follows its setting, light and mood. It is an example only: nothing of it is shown in the video.")).toBeInTheDocument();
    expect(within(open).getByLabelText("The setting (optional)")).toHaveAttribute("maxlength", "200");
    expect(within(open).getByRole("alert")).toHaveTextContent("Add at least one photo of the product.");
    expect(scenes()[0]).toHaveTextContent("The product in a sceneThe setting is left to your team");
    // One scene, and its length said.
    expect(screen.getByText("Your video will be 5 seconds long.")).toBeInTheDocument();

    // No photo of the product, no product video.
    fireEvent.click(screen.getByRole("button", { name: "Ask the Videographer" }));
    expect(await screen.findByText("A product scene has no photo of the product. Add one, or remove the scene.")).toBeInTheDocument();
    expect(sent).toEqual([]);

    await choose("Add photos", "tote.jpg");
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Photos chosen: 1" })).getAllByRole("listitem")).toHaveLength(1));
    expect(screen.queryByText(/^A product scene has no photo/)).not.toBeInTheDocument();
    await choose("Add an example", "cap.jpg");
    expect(await screen.findByRole("button", { name: "Remove the scene example" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add an example" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("The setting (optional)"), { target: { value: "On a marble counter" } });

    // A second scene of the same product: it starts with the photos of the first, and opens in its place.
    fireEvent.click(screen.getByRole("button", { name: "Add a product scene" }));
    expect(screen.queryByRole("group", { name: "The product in a scene (1)" })).not.toBeInTheDocument();
    const second = screen.getByRole("group", { name: "The product in a scene (2)" });
    expect(within(within(second).getByRole("list", { name: "Photos chosen: 1" })).getByTitle("Product photo 1")).toHaveAttribute("href", expect.stringContaining("/files/tote/"));
    expect(within(second).getByRole("button", { name: "Add an example" })).toBeInTheDocument();
    expect(screen.getByText("Your video will be 10 seconds long.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ask the Videographer" }));
    await waitFor(() => expect(sent).toEqual([{ shape: "tall", loop: false, scenes: [{ kind: "product", photos: ["tote"], line: "On a marble counter", example: "cap" }, { kind: "product", photos: ["tote"] }], sound: { music: { on: true }, voice: { on: false } }, on: { logo: true } }]));
    // Asked: the storyboard is empty again.
    expect(await screen.findByText("Asked. It is in your videos, and opens for review when it is ready.")).toBeInTheDocument();
    expect(scenes()).toEqual([]);
  });

  it("a product scene takes no more photos than the image model in use, has its own length beside a picture's, and says when it cannot be made now", async () => {
    mockApi(common({ [`GET ${base}/video-work/options`]: () => options({ product: { available: false, maxPhotos: 1, recommendedPhotos: 1, scenesDefault: 1, scenesMax: 2, secondsPerScene: 6 } }) }));
    await page();
    await add("tote.jpg");
    await waitFor(() => expect(order()).toEqual(["tote"]));
    // Pictures alone can be made now; what a product scene needs cannot.
    expect(screen.queryByText(/^A video can't be made right now/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a product scene" }));
    expect(await screen.findByText("A video can't be made right now. You can still ask: it starts by itself when it can.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask the Videographer" })).toBeEnabled();
    // A clip of 5 seconds for the picture, and one of 6 for the product scene.
    expect(screen.getByText("Your video will be 11 seconds long.")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Add photos" })).toBeEnabled();
    await choose("Add photos", "mug.jpg");
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Photos chosen: 1" })).getAllByRole("listitem")).toHaveLength(1));
    expect(screen.getByRole("button", { name: "Add photos" })).toBeDisabled();
  });

  it("a product scene in review shows what was decided for it (the product's photos, the setting and the scene example) and each scene with what moves", async () => {
    const draft = { ...DRAFT, text: "### Scene 1\nStill: On a marble counter by a window.\nMovement: Light passes over the counter. A slow push in.\n\n### Scene 2\nStill: On an oak shelf.\nMovement: A still camera." };
    const scene = asked({ sourceFileIds: ["tote"], brief: board([{ kind: "product", photos: ["tote"], line: "On a marble counter", example: "cap" }, { kind: "product", photos: ["tote"], line: "", example: null }]), draft });
    mockApi(common({ [`GET ${outputs}`]: () => ok({ outputs: [scene] }), [`GET ${base}/tasks/t1`]: () => ok(scene) }));
    await page();
    // In the list it says its shape and how many scenes it has.
    expect(await screen.findByRole("button", { name: "Open Video: Needs review" })).toHaveTextContent("Tall · Scenes: 2");
    const dialog = await review("Open Video: Needs review");
    const decided = await within(dialog).findByRole("region", { name: "What was decided" });
    expect(within(decided).getByText("Tall · Scenes: 2")).toBeInTheDocument();
    expect(Array.from(within(decided).getByRole("list", { name: "Scenes" }).children).map((row) => row.textContent)).toEqual(["1.The product in a scene: On a marble counterScene example:", "2.The product in a scene"]);
    expect(within(decided).getAllByTitle("Product photo 1")[0]).toHaveAttribute("href", expect.stringContaining("/files/tote/"));
    expect(within(decided).getByTitle("Scene example")).toHaveAttribute("href", expect.stringContaining("/files/cap/"));
    // Its photos are in its storyboard, scene by scene: not listed a second time.
    expect(within(dialog).queryByRole("list", { name: /Product photos/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("list", { name: /Pictures it is made of/ })).not.toBeInTheDocument();
    expect(within(within(dialog).getByRole("list", { name: "What each scene shows, and what moves" })).getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Scene 1The scene: On a marble counter by a window.What moves: Light passes over the counter. A slow push in.",
      "Scene 2The scene: On an oak shelf.What moves: A still camera.",
    ]);
    // Read as scenes: the text is not shown a second time as written.
    expect(within(dialog).queryByRole("list", { name: "What moves in each clip" })).not.toBeInTheDocument();
    expect(await within(dialog).findByLabelText("The video")).toBeInTheDocument();
  });

  it("takes no more scenes than a video is made of: six pictures and three product scenes", async () => {
    mockApi(common({ [`GET ${files}`]: () => library("a", "b", "c", "d", "e", "f", "g") }));
    await page();
    await add("a.jpg", "b.jpg", "c.jpg", "d.jpg", "e.jpg", "f.jpg");
    await waitFor(() => expect(order()).toHaveLength(6));
    expect(screen.getByRole("button", { name: "Add pictures" })).toBeDisabled();
    const more = screen.getByRole("button", { name: "Add a product scene" });
    fireEvent.click(more);
    fireEvent.click(more);
    expect(more).toBeEnabled();
    fireEvent.click(more);
    expect(scenes()).toHaveLength(9);
    expect(more).toBeDisabled();
  });

  it("says an ask the API refused on the form's own line, with what was chosen kept; switched off meanwhile, the notice takes the form's place", async () => {
    let refusal = apiError(400, "validation_failed");
    let on = true;
    mockApi(common({ "GET /v1/flags": () => flags(on), [`POST ${base}/video-work`]: () => refusal }));
    await page();
    await add("tote.jpg");
    await waitFor(() => expect(order()).toEqual(["tote"]));

    /** Sends the ask once the button is free again: it stays busy a moment after an answer. */
    const send = async () => {
      const button = screen.getByRole("button", { name: "Ask the Videographer" });
      await waitFor(() => expect(button).toBeEnabled());
      fireEvent.click(button);
    };
    const refused = () => screen.getAllByRole("alert").map((alert) => alert.textContent);
    await send();
    await waitFor(() => expect(refused()).toEqual([expect.stringMatching(/./)]));
    // What was chosen stays.
    expect(order()).toEqual(["tote"]);

    refusal = apiError(403, "team_closed");
    await send();
    expect(await screen.findByText("Your team isn't open yet.")).toBeInTheDocument();
    expect(order()).toEqual(["tote"]);
    // Changing the storyboard takes the refusal away.
    fireEvent.click(screen.getByRole("switch", { name: "A loop" }));
    expect(screen.queryByText("Your team isn't open yet.")).not.toBeInTheDocument();

    refusal = apiError(403, "ai_video_closed");
    on = false;
    await send();
    // The form says why first; once the switch is read again, the notice stands alone in its place.
    await waitFor(() => expect(screen.queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument());
    expect(screen.getByText("Your team can't make videos yet.")).toBeInTheDocument();
    expect(scenes()).toEqual([]);
  });

  it("lists every video with where it stands; one in review is played, with its lines and its storyboard, and approved", async () => {
    const calls: string[] = [];
    let now: object = asked();
    mockApi(
      common({
        [`GET ${outputs}`]: () => ok({ outputs: [now, asked({ taskId: "t2", status: "working", draft: null, shape: "wide", sourceFileIds: ["cap"], brief: board([picture("cap")], { shape: "wide" }) }), asked({ taskId: "t3", campaignId: "c1", campaignTitle: "Winter launch", what: "A short video of the gift sets", shape: null, sourceFileIds: [], brief: null, status: "failed", error: "photo_missing", draft: null })] }),
        [`GET ${base}/tasks/t1`]: () => ok(now),
        [`POST ${base}/tasks/t1/approve`]: () => {
          calls.push("approve");
          now = asked({ status: "approved" });
          return ok(now);
        },
      }),
    );
    await page();
    const list = await screen.findByRole("list", { name: "Your videos" });
    expect(within(list).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Open Video: Needs review", "Open Video: Working", "Open A short video of the gift sets: Failed"]);
    expect(within(list).getByText("Tall · Scenes: 2")).toBeInTheDocument();
    expect(within(list).getByText("Wide · Scenes: 1")).toBeInTheDocument();
    expect(within(list).getByText("Tall · Campaign: Winter launch")).toBeInTheDocument();

    const dialog = await review("Open Video: Needs review");
    const player = await within(dialog).findByLabelText("The video");
    expect(player).toHaveAttribute("src", expect.stringMatching(/\/v1\/workspaces\/w1\/files\/v1\/content$/));
    expect(player).toHaveAttribute("poster", expect.stringMatching(/\/files\/v1\/content\?variant=thumbnail$/));
    expect(player).toHaveAttribute("controls");
    expect(player).not.toHaveAttribute("autoplay");
    expect(player).not.toHaveAttribute("crossorigin");
    expect(within(dialog).getByRole("link", { name: "Download the video" })).toHaveAttribute("href", expect.stringMatching(/\/files\/v1\/content\?download=1$/));
    expect(within(within(dialog).getByRole("list", { name: "What moves in each clip" })).getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Clip 1: Steam rises from the cup. A slow push in.", "Clip 2: The ribbon stirs. The camera stays still."]);
    // The pictures it is made of are in its storyboard, scene by scene.
    const decided = within(dialog).getByRole("region", { name: "What was decided" });
    expect(within(within(decided).getByRole("list", { name: "Scenes" })).getAllByRole("listitem").map((row) => row.textContent)).toEqual(["1.A picture brought to life", "2.A picture brought to life"]);
    expect(within(decided).getByTitle("Picture 1")).toHaveAttribute("href", expect.stringContaining("/files/tote/"));
    expect(within(decided).getByTitle("Picture 2")).toHaveAttribute("href", expect.stringContaining("/files/mug/"));
    expect(within(dialog).queryByRole("list", { name: /Pictures it is made of/ })).not.toBeInTheDocument();
    expect(within(dialog).getByText("Approve it to keep it in your Files, ready for a post or your store.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Discard: Video" })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Approve: Video" }));
    await waitFor(() => expect(calls).toEqual(["approve"]));
    expect(await within(dialog).findByText("Saved to Files.")).toBeInTheDocument();
  });

  it("sends a video back with a note, saying it is made and charged again; a refusal to approve says why", async () => {
    const calls: [string, object][] = [];
    let now: object = asked();
    mockApi(
      common({
        [`GET ${outputs}`]: () => ok({ outputs: [now] }),
        [`GET ${base}/tasks/t1`]: () => ok(now),
        [`POST ${base}/tasks/t1/approve`]: () => apiError(403, "forbidden"),
        [`POST ${base}/tasks/t1/changes`]: async (request) => {
          calls.push(["changes", (await request.json()) as object]);
          now = asked({ status: "changes_requested", changeNote: "Slower" });
          return ok(now);
        },
      }),
    );
    await page();
    const dialog = await review("Open Video: Needs review");
    fireEvent.click(await within(dialog).findByRole("button", { name: "Approve: Video" }));
    expect(await within(dialog).findByText("You don't have access to this.")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Ask for changes: Video" }));
    expect(within(dialog).getByText("Up to 1000 characters. The whole video is made again with this, and uses credits again. To change only its music or its voiceover, use Change the sound.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("What should change?"), { target: { value: "Slower" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send back" }));
    await waitFor(() => expect(calls).toEqual([["changes", { note: "Slower" }]]));
    expect(await within(dialog).findByText("Changes requested")).toBeInTheDocument();
  });

  it("says when the videos did not load, and reads them again on request", async () => {
    let fail = true;
    mockApi(common({ [`GET ${outputs}`]: () => (fail ? apiError(403, "forbidden") : ok({ outputs: [] })) }));
    await page();
    expect(await screen.findByText("The work did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No video yet. Add scenes and ask for your first one.")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi(common({ [`GET ${outputs}`]: () => ok({ outputs: [asked()] }) }));
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "استوديو الفيديو" })).toBeInTheDocument();
    const row = await screen.findByRole("button", { name: "افتح فيديو: محتاجة مراجعة" });
    expect(row).toHaveTextContent("طويل · المشاهد: 2");
    expect(await screen.findByRole("button", { name: "اطلب من مصوّر الفيديو" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "الشكل" })).toHaveAttribute("dir", "rtl");
    expect(screen.getByText("كل مشهد بيزوّد 5 ثانية.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "فيديو بيتكرر" })).not.toBeChecked();
    // The storyboard's two ways to add a scene, and a product scene's own fields.
    expect(screen.getByRole("button", { name: "ضيف صور" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ضيف مشهد للمنتج" }));
    const open = await screen.findByRole("group", { name: "المنتج في مشهد (1)" });
    expect(within(open).getByLabelText("المكان (اختياري)")).toBeInTheDocument();
    expect(within(open).getByRole("button", { name: "ضيف مثال" })).toBeInTheDocument();
    expect(within(open).getByRole("alert")).toHaveTextContent("ضيف صورة واحدة للمنتج على الأقل.");
    fireEvent.click(screen.getByRole("button", { name: "اطلب من مصوّر الفيديو" }));
    expect(await screen.findByText("في مشهد للمنتج من غير صورة للمنتج. ضيف صورة، أو شيل المشهد.")).toBeInTheDocument();
  });
});
