import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { AskVideoDialog } from "./ask-video.dialog";
import { useVideoPlace } from "./use-video-place";
import { askKey, forgetAsks } from "./video-place-rules";

const base = "/v1/workspaces/w1/team";
const files = "/v1/workspaces/w1/files";
const SHAPES = [
  { id: "tall", width: 720, height: 1280 },
  { id: "square", width: 960, height: 960 },
  { id: "wide", width: 1280, height: 720 },
];
const file = (id: string) => ({ id, kind: "photo", name: `${id}.jpg`, mimeType: "image/jpeg", sizeBytes: 1000, width: 800, height: 600, durationMs: null, hasThumbnail: true, uploadedByName: "Test Owner", createdAt: "2026-01-10T09:00:00.000Z", expiresAt: null, logoSlot: null, photoLabel: null, productId: null });
const DRAFT = { id: "d1", version: 1, text: "### Clip 1\nSteam rises from the cup.", fileId: "v1", pageId: null, preview: false, pictures: [], posts: [], credits: 180, createdAt: "2026-01-12T09:00:00.000Z" };
const task = (extra: object = {}) => ({ taskId: "t1", role: "video", campaignId: null, campaignTitle: null, chatId: null, approvedAutomatically: false, what: "", status: "queued", error: null, changeNote: null, changePicture: null, make: "video", shape: "wide", sourceFileIds: ["tote"], cleanFileIds: [], brief: { video: { shape: "wide", loop: true, note: "", scenes: [{ kind: "picture", fileId: "tote", picture: null, line: "" }] } }, direction: null, faceFileIds: [], full: false, draft: null, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });
const common = (extra: Parameters<typeof mockApi>[0] = {}): Parameters<typeof mockApi>[0] => ({
  "GET /v1/flags": () => ok({ agents: true, ai_video: true }),
  [`GET ${base}/video-work/options`]: () => ok({ available: true, picturesMax: 6, secondsPerPicture: 5, product: { available: true, maxPhotos: 4, recommendedPhotos: 4, scenesDefault: 1, scenesMax: 3, secondsPerScene: 5 }, shapes: SHAPES }),
  [`GET ${files}`]: () => ok({ items: [file("tote")], total: 1, page: 1, pageSize: 50, workspaceBytes: 0, canManage: true }),
  ...extra,
});
const KEY = askKey("w1", "hero");

/** A place with a video: what it says meanwhile, the button that opens the window, and the video it was handed. */
function Place({ ratio }: { ratio?: readonly [number, number] }) {
  const place = useVideoPlace("w1", "hero");
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState("none");
  return (
    <>
      <p data-testid="pending">{place.pending ?? "nothing asked"}</p>
      <p data-testid="used">{used}</p>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && <AskVideoDialog workspaceId="w1" leftBytes={null} place={place} ratio={ratio} approveNote="Approving puts it in the hero." onUse={setUsed} onClose={() => setOpen(false)} />}
    </>
  );
}
const show = async (ratio?: readonly [number, number]) => {
  await renderWithRouter(<Place ratio={ratio} />, "/w/w1/website/editor");
  fireEvent.click(await screen.findByRole("button", { name: "Open" }));
  return screen.findByRole("dialog", { name: "Ask your Videographer" });
};
const pick = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
  const library = (await screen.findAllByRole("dialog")).at(-1)!;
  fireEvent.click(await within(library).findByRole("checkbox", { name: "tote.jpg" }));
  fireEvent.click(within(library).getByRole("button", { name: /^Add 1 picture/ }));
};
const again = () => act(() => queryClient.invalidateQueries({ queryKey: ["workspaces", "w1", "team"] }));

/** docs/features/videos.md, "On the store" and Actions (asking from the editors) */
describe("AskVideoDialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    forgetAsks();
  });

  it("a product scene is asked from a place the same way: added as a scene, with the product's photos, in the shape that suits the place; the loop can be switched off", async () => {
    const calls: object[] = [];
    const scene = { video: { shape: "wide", loop: false, note: "", scenes: [{ kind: "product", photos: ["tote"], line: "", example: null }] } };
    mockApi(
      common({
        [`POST ${base}/video-work`]: async (request) => {
          calls.push((await request.json()) as object);
          return ok(task({ brief: scene }), 201);
        },
        [`GET ${base}/tasks/t1`]: () => ok(task({ brief: scene })),
      }),
    );
    const dialog = await show([16, 9]);
    fireEvent.click(await within(dialog).findByRole("button", { name: "Add a product scene" }));
    const open = await within(dialog).findByRole("group", { name: "The product in a scene (1)" });
    fireEvent.click(within(open).getByRole("button", { name: "Add photos" }));
    const library = (await screen.findAllByRole("dialog")).at(-1)!;
    fireEvent.click(await within(library).findByRole("checkbox", { name: "tote.jpg" }));
    fireEvent.click(within(library).getByRole("button", { name: /^Add 1 picture/ }));
    await waitFor(() => expect(within(dialog).getByRole("list", { name: "Photos chosen: 1" })).toBeInTheDocument());
    // A store's page plays its video over and over: asked as a loop unless the person says otherwise.
    const loop = within(dialog).getByRole("switch", { name: "A loop" });
    expect(loop).toBeChecked();
    fireEvent.click(loop);
    fireEvent.click(within(dialog).getByRole("button", { name: "Ask the Videographer" }));
    await waitFor(() => expect(calls).toEqual([{ shape: "wide", loop: false, scenes: [{ kind: "product", photos: ["tote"] }], sound: { music: { on: true }, voice: { on: false } }, on: { logo: true } }]));
    expect(await within(dialog).findByText("Your team is making it. This takes a few minutes; you can close this and it keeps going.")).toBeInTheDocument();
  });

  it("asks in the shape that suits the place and as a loop, follows the work, then hands the approved video to the place", async () => {
    const calls: [string, object?][] = [];
    let now: object = task();
    mockApi(
      common({
        [`POST ${base}/video-work`]: async (request) => {
          calls.push(["ask", (await request.json()) as object]);
          return ok(now, 201);
        },
        [`GET ${base}/tasks/t1`]: () => ok(now),
        [`POST ${base}/tasks/t1/approve`]: () => {
          calls.push(["approve"]);
          now = task({ status: "approved", draft: DRAFT });
          return ok(now);
        },
      }),
    );
    const dialog = await show([16, 9]);
    // A wide place on a store: the form opens on the wide shape, as a loop.
    expect(await within(dialog).findByRole("radio", { name: /Wide/ })).toBeChecked();
    expect(within(dialog).getByRole("switch", { name: "A loop" })).toBeChecked();
    await pick();
    fireEvent.click(within(dialog).getByRole("button", { name: "Ask the Videographer" }));
    await waitFor(() => expect(calls).toEqual([["ask", { shape: "wide", loop: true, scenes: [{ kind: "picture", fileId: "tote" }], sound: { music: { on: false }, voice: { on: false } }, on: { logo: false } }]]));

    // The work as it moves, and it can be left.
    expect(await within(dialog).findByText("Your team is making it. This takes a few minutes; you can close this and it keeps going.")).toBeInTheDocument();
    expect(within(dialog).getByText("Queued")).toBeInTheDocument();
    expect(screen.getByTestId("pending")).toHaveTextContent("making");
    expect(window.sessionStorage.getItem(KEY)).toBe("t1");
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByTestId("pending")).toHaveTextContent("making");

    // Made: the place says so, and the window opens on the draft with what approving does here.
    now = task({ status: "in_review", draft: DRAFT });
    await again();
    await waitFor(() => expect(screen.getByTestId("pending")).toHaveTextContent("review"));
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    const review = await screen.findByRole("dialog", { name: "Ask your Videographer" });
    expect(within(review).getByText("Approving puts it in the hero.")).toBeInTheDocument();
    expect(await within(review).findByLabelText("The video")).toHaveAttribute("src", expect.stringMatching(/\/files\/v1\/content$/));
    // What it cost is said now that it is made.
    expect(within(review).getByText("Credits this draft used: 180")).toBeInTheDocument();
    expect(within(review).getByRole("button", { name: "Ask for changes: Video" })).toBeInTheDocument();
    expect(within(review).getByRole("button", { name: "Discard: Video" })).toBeInTheDocument();

    fireEvent.click(within(review).getByRole("button", { name: "Approve: Video" }));
    await waitFor(() => expect(screen.getByTestId("used")).toHaveTextContent("v1"));
    expect(calls.at(-1)).toEqual(["approve"]);
    // Handed over: the window is closed and the place waits on nothing.
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByTestId("pending")).toHaveTextContent("nothing asked");
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it("opens again on an ask made before the page was read again; one that is gone or over is forgotten", async () => {
    window.sessionStorage.setItem(KEY, "t1");
    let now: object = task({ status: "working" });
    mockApi(common({ [`GET ${base}/tasks/t1`]: () => ok(now) }));
    const dialog = await show();
    expect(await within(dialog).findByText("Working")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument();

    // Approved somewhere else: its video is in the files to choose, and nothing is put here by itself.
    now = task({ status: "approved", draft: DRAFT });
    await again();
    expect(await within(dialog).findByRole("button", { name: "Ask the Videographer" })).toBeInTheDocument();
    expect(screen.getByTestId("used")).toHaveTextContent("none");
    expect(screen.getByTestId("pending")).toHaveTextContent("nothing asked");
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it("forgets an ask whose task is gone, and offers the ask again", async () => {
    window.sessionStorage.setItem(KEY, "t1");
    mockApi(common({ [`GET ${base}/tasks/t1`]: () => apiError(404, "not_found") }));
    const dialog = await show();
    expect(await within(dialog).findByRole("button", { name: "Ask the Videographer" })).toBeInTheDocument();
    expect(screen.getByTestId("pending")).toHaveTextContent("nothing asked");
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it("says why a video was not made, runs it again, and goes back to the ask when it is discarded", async () => {
    window.sessionStorage.setItem(KEY, "t1");
    const calls: string[] = [];
    let now: object = task({ status: "failed", error: "failed" });
    mockApi(
      common({
        [`GET ${base}/tasks/t1`]: () => ok(now),
        [`POST ${base}/tasks/t1/retry`]: () => {
          calls.push("retry");
          now = task();
          return ok(now);
        },
        [`POST ${base}/tasks/t1/discard`]: () => {
          calls.push("discard");
          now = task({ status: "cancelled" });
          return ok(now);
        },
      }),
    );
    const dialog = await show();
    expect(await within(dialog).findByText("The video was not made. Run it again, or discard it and ask for another.")).toBeInTheDocument();
    expect(screen.getByTestId("pending")).toHaveTextContent("failed");
    fireEvent.click(within(dialog).getByRole("button", { name: "Run task Video again" }));
    await waitFor(() => expect(calls).toEqual(["retry"]));
    expect(await within(dialog).findByText(/^Your team is making it/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Discard: Video" }));
    await waitFor(() => expect(calls).toEqual(["retry", "discard"]));
    expect(await within(dialog).findByRole("button", { name: "Ask the Videographer" })).toBeInTheDocument();
    expect(screen.getByTestId("pending")).toHaveTextContent("nothing asked");
  });

  it("says when the work did not load and reads it again; a refused ask stays in the form", async () => {
    window.sessionStorage.setItem(KEY, "t1");
    let fails = true;
    mockApi(
      common({
        [`GET ${base}/tasks/t1`]: () => (fails ? apiError(403, "forbidden") : ok(task({ status: "cancelled" }))),
        [`POST ${base}/video-work`]: () => apiError(403, "team_closed"),
      }),
    );
    const dialog = await show();
    expect(await within(dialog).findByText("The work did not load. You don't have access to this.")).toBeInTheDocument();
    fails = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
    // It was discarded meanwhile: the ask again.
    await pick();
    fireEvent.click(within(dialog).getByRole("button", { name: "Ask the Videographer" }));
    expect(await within(dialog).findByText("Your team isn't open yet.")).toBeInTheDocument();
    expect(screen.getByTestId("pending")).toHaveTextContent("nothing asked");
    // What was chosen stays.
    expect(within(dialog).getByRole("list", { name: "Scenes" }).children).toHaveLength(1);
  });

  it("with videos switched off the notice stands in the ask's place", async () => {
    mockApi(common({ "GET /v1/flags": () => ok({ agents: true, ai_video: false }) }));
    const dialog = await show();
    expect(await within(dialog).findByText("Your team can't make videos yet.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    window.sessionStorage.setItem(KEY, "t1");
    mockApi(common({ [`GET ${base}/tasks/t1`]: () => ok(task({ status: "working" })) }));
    await renderWithRouter(<Place />, "/w/w1/website/editor");
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { name: "اطلب من مصوّر الفيديو" });
    expect(await within(dialog).findByText("فريقك بيعمله. ده بياخد كام دقيقة؛ تقدر تقفل ده والشغل هيكمّل.")).toBeInTheDocument();
  });
});
