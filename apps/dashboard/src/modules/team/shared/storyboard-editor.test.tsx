import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { type ComponentProps, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { EMPTY_STORYBOARD, type SceneBrief, type Storyboard } from "./brief";
import { StoryboardEditor } from "./storyboard-editor";

const file = (id: string) => ({ id, kind: "photo", name: `${id}.jpg`, mimeType: "image/jpeg", sizeBytes: 1000, width: 800, height: 600, durationMs: null, hasThumbnail: true, uploadedByName: "Test Owner", createdAt: "2026-01-10T09:00:00.000Z", expiresAt: null, logoSlot: null, photoLabel: null, productId: null });
/** The workspace's files, as the library reads them. */
const files = (...ids: string[]) => mockApi({ "GET /v1/workspaces/w1/files": () => ok({ items: ids.map(file), total: ids.length, page: 1, pageSize: 50, workspaceBytes: 0, canManage: true }) });
const picture = (fileId: string | null, extra: Partial<SceneBrief> = {}): SceneBrief => ({ kind: "picture", fileId, picture: null, line: "", ...extra });
const product = (photos: string[], extra: Partial<SceneBrief> = {}): SceneBrief => ({ kind: "product", photos, line: "", example: null, ...extra });
const board = (scenes: SceneBrief[], extra: Partial<Storyboard> = {}): Storyboard => ({ ...EMPTY_STORYBOARD, scenes, ...extra });

/** The storyboard as the editor last handed it over. */
let value: Storyboard;
/** The editor with the state its owner keeps: it is controlled. */
function Held({ start, ...props }: { start: Storyboard } & Omit<ComponentProps<typeof StoryboardEditor>, "workspaceId" | "value" | "onChange">) {
  const [held, setHeld] = useState(start);
  return (
    <StoryboardEditor
      workspaceId="w1"
      value={held}
      onChange={(next) => {
        value = next;
        setHeld(next);
      }}
      {...props}
    />
  );
}
const edit = (start: Storyboard, props: Omit<ComponentProps<typeof Held>, "start"> = {}) => {
  value = start;
  return renderWithRouter(<Held start={start} {...props} />, "/w/w1/team/video");
};
/** Chooses pictures in the library, in the order given, for what `button` adds. */
const choose = async (button: string, ...names: string[]) => {
  fireEvent.click(screen.getByRole("button", { name: button }));
  const dialog = await screen.findByRole("dialog", { name: /./ });
  for (const name of names) fireEvent.click(await within(dialog).findByRole("checkbox", { name }));
  fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(`^Add ${String(names.length)} picture`) }));
};
const rows = () => Array.from(screen.queryByRole("list", { name: "Scenes" })?.children ?? []) as HTMLElement[];

/** docs/features/videos.md, The storyboard */
describe("StoryboardEditor", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("starts with no scene, and adds picture scenes from the workspace's files in the order chosen", async () => {
    files("tote", "mug", "cap");
    await edit(board([]), { library: { leftBytes: null } });
    expect(screen.getByText("Each scene is one clip, in this order. Up to 6 pictures brought to life and 3 product scenes, mixed as you like.")).toBeInTheDocument();
    expect(rows()).toEqual([]);
    // With files to choose from, nothing says the pictures are those of a chat.
    expect(screen.queryByText(/sent in this chat/)).not.toBeInTheDocument();

    await choose("Add pictures", "mug.jpg", "tote.jpg");
    await waitFor(() => expect(value.scenes).toEqual([picture("mug"), picture("tote")]));
    expect(rows().map((row) => row.textContent)).toEqual(["1A picture brought to lifeThe picture says what moves", "2A picture brought to lifeThe picture says what moves"]);
    expect(within(rows()[0]!).getByTitle("Picture 1")).toHaveAttribute("href", expect.stringContaining("/files/mug/"));

    // More are added after those already there.
    await choose("Add pictures", "cap.jpg");
    await waitFor(() => expect(value.scenes.map((scene) => scene.fileId)).toEqual(["mug", "tote", "cap"]));
  });

  it("gives a scene a shot by its name, shown on its row, and leaves it to the team again", async () => {
    files();
    await edit(board([picture("mug")]));
    fireEvent.click(screen.getByRole("button", { name: "Edit scene 1" }));
    const pick = async (name: RegExp) => {
      fireEvent.keyDown(screen.getByRole("combobox", { name: "Shot" }), { key: "ArrowDown" });
      fireEvent.click(await screen.findByRole("option", { name }));
    };
    await pick(/^Rising steam/);
    await waitFor(() => expect(value.scenes[0]!.shot).toBe("steam"));
    expect(rows()[0]).toHaveTextContent("Shot: Rising steam");
    await pick(/^Your team picks/);
    await waitFor(() => expect(value.scenes[0]!.shot).toBeUndefined());
  });

  it("adds a product scene, open on its photos, its scene example and its setting; the next one starts with the same photos", async () => {
    files("tote", "cap");
    await edit(board([picture("mug")]), { library: { leftBytes: null } });
    fireEvent.click(screen.getByRole("button", { name: "Add a product scene" }));
    expect(value.scenes).toEqual([picture("mug"), product([])]);
    const open = screen.getByRole("group", { name: "The product in a scene (2)" });
    expect(within(open).getByText("Use photos of the product itself. It is shown exactly as your photos show it, never made up, and with no people in the video.")).toBeInTheDocument();
    expect(within(open).getByRole("alert")).toHaveTextContent("Add at least one photo of the product.");

    await choose("Add photos", "tote.jpg");
    await waitFor(() => expect(value.scenes[1]!.photos).toEqual(["tote"]));
    expect(within(open).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(within(open).getByRole("list", { name: "Photos chosen: 1" })).getByTitle("Product photo 1")).toHaveAttribute("href", expect.stringContaining("/files/tote/"));

    await choose("Add an example", "cap.jpg");
    await waitFor(() => expect(value.scenes[1]!.example).toBe("cap"));
    expect(within(open).queryByRole("button", { name: "Add an example" })).not.toBeInTheDocument();
    fireEvent.click(within(open).getByRole("button", { name: "Remove the scene example" }));
    expect(value.scenes[1]!.example).toBeNull();
    expect(within(open).getByRole("button", { name: "Add an example" })).toBeInTheDocument();

    fireEvent.change(within(open).getByLabelText("The setting (optional)"), { target: { value: "On a marble counter" } });
    expect(value.scenes[1]).toEqual(product(["tote"], { line: "On a marble counter" }));
    expect(rows()[1]).toHaveTextContent("The product in a sceneOn a marble counter");

    // The same product in another setting: its photos come with it.
    fireEvent.click(screen.getByRole("button", { name: "Add a product scene" }));
    expect(value.scenes[2]).toEqual(product(["tote"]));
    expect(screen.getByRole("group", { name: "The product in a scene (3)" })).toBeInTheDocument();
    // One scene is open at a time.
    expect(screen.queryByRole("group", { name: "The product in a scene (2)" })).not.toBeInTheDocument();
    // A photo taken out of a scene: with files to choose from, the last one too.
    fireEvent.click(screen.getByRole("button", { name: "Remove Product photo 1" }));
    expect(value.scenes[2]!.photos).toEqual([]);
    expect(value.scenes[1]!.photos).toEqual(["tote"]);
  });

  it("opens one scene to say what happens in it, and to choose another picture for it", async () => {
    files("cap");
    await edit(board([picture("tote"), picture("mug", { line: "The ribbon stirs" })]), { library: { leftBytes: null } });
    expect(rows()[1]).toHaveTextContent("The ribbon stirs");
    const pencil = screen.getByRole("button", { name: "Edit scene 1" });
    expect(pencil).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(pencil);
    expect(pencil).toHaveAttribute("aria-expanded", "true");
    const open = screen.getByRole("group", { name: "A picture brought to life (1)" });
    const line = within(open).getByLabelText("What happens (optional)");
    expect(line).toHaveAttribute("maxlength", "200");
    expect(line).toHaveAccessibleDescription("Up to 200 characters. Leave it empty and the picture says what moves.");
    fireEvent.change(line, { target: { value: "Steam rises" } });
    expect(value.scenes).toEqual([picture("tote", { line: "Steam rises" }), picture("mug", { line: "The ribbon stirs" })]);

    await choose("Choose another picture", "cap.jpg");
    await waitFor(() => expect(value.scenes[0]).toEqual(picture("cap", { line: "Steam rises" })));

    // Opening another closes this one; Done closes it.
    fireEvent.click(screen.getByRole("button", { name: "Edit scene 2" }));
    expect(screen.queryByRole("group", { name: "A picture brought to life (1)" })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("group", { name: "A picture brought to life (2)" })).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent("Steam rises");
  });

  it("moves a scene earlier or later with buttons, not past either end, and removes one", async () => {
    await edit(board([picture("a"), product(["p"]), picture("c")]));
    expect(screen.getByRole("button", { name: "Move scene 1 earlier" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move scene 3 later" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Move scene 3 earlier" }));
    expect(value.scenes).toEqual([picture("a"), picture("c"), product(["p"])]);
    fireEvent.click(screen.getByRole("button", { name: "Move scene 1 later" }));
    expect(value.scenes).toEqual([picture("c"), picture("a"), product(["p"])]);
    fireEvent.click(screen.getByRole("button", { name: "Remove scene 2" }));
    expect(value.scenes).toEqual([picture("c"), product(["p"])]);
    expect(rows()).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Remove scene 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove scene 1" }));
    expect(value.scenes).toEqual([]);
    expect(rows()).toEqual([]);
  });

  it("chooses the video's shape, whether it loops, and a note for the whole of it", async () => {
    await edit(board([picture("a")]));
    // Where the place does not say their sizes, the three shapes by name.
    const shapes = within(screen.getByRole("radiogroup", { name: "Shape" })).getAllByRole("radio");
    expect(shapes.map((shape) => shape.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
    expect(screen.getByRole("radio", { name: /^Tall\s*9:16\s*Reels and stories$/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^Square\s*1:1$/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /^Wide\s*16:9$/ }));
    expect(value.shape).toBe("wide");

    const loop = screen.getByRole("switch", { name: "A loop" });
    expect(loop).not.toBeChecked();
    expect(loop).toHaveAccessibleDescription("The video ends close to where it begins, for a place that plays it over and over. Your team aims for it; a perfect loop is not promised.");
    fireEvent.click(loop);
    expect(value.loop).toBe(true);
    expect(loop).toBeChecked();
    fireEvent.click(loop);
    expect(value.loop).toBe(false);

    const note = screen.getByLabelText("For the whole video (optional)");
    expect(note).toHaveAttribute("maxlength", "300");
    fireEvent.change(note, { target: { value: "Slow and calm" } });
    expect(value).toEqual({ shape: "wide", loop: false, note: "Slow and calm", scenes: [picture("a")], sound: { music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: true, end: { on: false, items: [], text: "", productId: null, discountId: null, language: null } } });
  });

  it("shows the shapes a place offers by their sizes, and takes no more scenes or photos than it may", async () => {
    files("a", "b");
    const full = [...["a", "b", "c", "d", "e", "f"].map((id) => picture(id)), product(["p"]), product(["p"]), product(["p"])];
    const shown = await edit(board(full), { library: { leftBytes: null }, shapes: [{ id: "square", width: 960, height: 960 }, { id: "wide", width: 1280, height: 720 }] });
    expect(within(screen.getByRole("radiogroup", { name: "Shape" })).getAllByRole("radio")).toHaveLength(2);
    expect(screen.getByRole("radio", { name: /^Wide\s*16:9$/ })).toBeInTheDocument();
    // Six pictures and three product scenes: no more of either.
    expect(screen.getByRole("button", { name: "Add pictures" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add a product scene" })).toBeDisabled();
    shown.unmount();

    // A scene takes as many photos of the product as the image model in use reads.
    await edit(board([product(["p"])]), { library: { leftBytes: null }, photosMax: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Edit scene 1" }));
    expect(screen.getByRole("button", { name: "Add photos" })).toBeEnabled();
    await choose("Add photos", "a.jpg");
    await waitFor(() => expect(value.scenes[0]!.photos).toEqual(["p", "a"]));
    expect(screen.getByRole("button", { name: "Add photos" })).toBeDisabled();
  });

  it("without the workspace's files (a chat's card) no picture is added: the scenes it has are reworded, moved and removed", async () => {
    await edit(board([picture("a"), product(["p"], { example: "s" })]));
    expect(screen.queryByRole("button", { name: "Add pictures" })).not.toBeInTheDocument();
    expect(screen.getByText("The pictures are the ones you sent in this chat. To use others, send them here and ask again.")).toBeInTheDocument();

    // A picture scene keeps its picture: only what happens is written.
    fireEvent.click(screen.getByRole("button", { name: "Edit scene 1" }));
    const first = screen.getByRole("group", { name: "A picture brought to life (1)" });
    expect(within(first).queryByRole("button", { name: /^Choose/ })).not.toBeInTheDocument();
    fireEvent.change(within(first).getByLabelText("What happens (optional)"), { target: { value: "A slow push in" } });
    expect(value.scenes[0]).toEqual(picture("a", { line: "A slow push in" }));

    // A product scene keeps its one photo; the example it follows can be dropped, not replaced.
    fireEvent.click(screen.getByRole("button", { name: "Edit scene 2" }));
    const second = screen.getByRole("group", { name: "The product in a scene (2)" });
    expect(within(second).queryByRole("button", { name: "Add photos" })).not.toBeInTheDocument();
    expect(within(second).queryByRole("button", { name: "Remove Product photo 1" })).not.toBeInTheDocument();
    fireEvent.click(within(second).getByRole("button", { name: "Remove the scene example" }));
    expect(value.scenes[1]).toEqual(product(["p"]));
    expect(within(second).queryByRole("button", { name: "Add an example" })).not.toBeInTheDocument();
    expect(within(second).queryByText("Scene example (optional)")).not.toBeInTheDocument();

    // Another scene of the same product needs no new picture, so it can still be added.
    fireEvent.click(screen.getByRole("button", { name: "Add a product scene" }));
    expect(value.scenes).toEqual([picture("a", { line: "A slow push in" }), product(["p"]), product(["p"])]);
    fireEvent.click(screen.getByRole("button", { name: "Move scene 3 earlier" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove scene 3" }));
    expect(value.scenes).toEqual([picture("a", { line: "A slow push in" }), product(["p"])]);
  });

  it("with only pictures and no files to choose from, a product scene cannot be added", async () => {
    await edit(board([picture("a")]));
    expect(screen.queryByRole("button", { name: "Add a product scene" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add one of the Designer's pictures" })).not.toBeInTheDocument();
  });

  it("in a plan with a Designer's task, a scene can be one of the Designer's pictures, the next one not used yet", async () => {
    await edit(board([picture(null, { picture: 1 })]), { designer: true });
    expect(rows()[0]).toHaveTextContent("The Designer's picture 1");
    fireEvent.click(screen.getByRole("button", { name: "Add one of the Designer's pictures" }));
    expect(value.scenes).toEqual([picture(null, { picture: 1 }), picture(null, { picture: 2 })]);
    fireEvent.click(screen.getByRole("button", { name: "Edit scene 2" }));
    const open = screen.getByRole("group", { name: "The Designer's picture 2 (2)" });
    const source = within(open).getByRole("radiogroup", { name: "The picture" });
    expect(within(source).getAllByRole("radio")).toHaveLength(6);
    expect(within(source).getByRole("radio", { name: "The Designer's picture 2" })).toBeChecked();
    fireEvent.click(within(source).getByRole("radio", { name: "The Designer's picture 4" }));
    expect(value.scenes[1]).toEqual(picture(null, { picture: 4 }));
  });

  it("while it is being sent nothing is changed", async () => {
    await edit(board([picture("a"), picture("b")]), { library: { leftBytes: null }, disabled: true });
    for (const name of ["Move scene 2 earlier", "Edit scene 1", "Remove scene 1", "Add pictures", "Add a product scene"]) expect(screen.getByRole("button", { name })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "A loop" })).toBeDisabled();
    expect(screen.getByLabelText("For the whole video (optional)")).toBeDisabled();
    for (const shape of within(screen.getByRole("radiogroup", { name: "Shape" })).getAllByRole("radio")) expect(shape).toBeDisabled();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await edit(board([picture("a", { line: "" }), product(["p"])]));
    expect(screen.getByRole("list", { name: "المشاهد" }).children).toHaveLength(2);
    expect(screen.getByText("الصور هي اللي بعتّها في المحادثة دي. عشان تستخدم غيرها، ابعتها هنا واطلب تاني.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "ضيف صور" })).not.toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "الشكل" })).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("switch", { name: "فيديو بيتكرر" })).toBeInTheDocument();
    expect(screen.getByLabelText("للفيديو كله (اختياري)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "أخّر المشهد 1" }));
    expect(value.scenes).toEqual([product(["p"]), picture("a")]);
    fireEvent.click(screen.getByRole("button", { name: "عدّل المشهد 2" }));
    expect(within(screen.getByRole("group", { name: "صورة بتتحرك (2)" })).getByLabelText("إيه اللي يحصل (اختياري)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "شيل المشهد 1" }));
    expect(value.scenes).toEqual([picture("a")]);
  });
});
