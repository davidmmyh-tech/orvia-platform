import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { defaultSettings, essential } from "@orvistra/templates";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { filesChanged } from "@/lib/files/files-queries";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import type { StoreSite } from "../../shared/site.service";
import { EditorPage } from "./editor.page";

const STORE = "/v1/workspaces/w1/store";
const SITE = `${STORE}/site`;
const TEAM = "/v1/workspaces/w1/team";
const FILES = "/v1/workspaces/w1/files";
const VIDEO = "00000000-0000-4000-8000-0000000000a1";
/** Where the tab remembers what this setting asked for: per workspace, template and setting. */
const KEY = "orvistra.video.ask:w1:site:essential:home.hero.video";

const site = (over: Partial<StoreSite> = {}): StoreSite =>
  ({
    template: "essential",
    version: essential.version,
    settings: defaultSettings(essential),
    facts: { name: "Test Business 1", offer: "Test bags", country: "EG", languages: ["en"], defaultLanguage: "en", logo: { main: null, dark: null }, colors: { main: null, accent: null, background: null, text: null }, fonts: { heading: null, body: null }, channels: [] },
    pictures: {},
    models: [],
    videos: {},
    canEdit: true,
    fontChoices: ["Cairo", "Inter"],
    ...over,
  }) as StoreSite;
const photo = { id: "tote", kind: "photo", name: "tote.jpg", mimeType: "image/jpeg", sizeBytes: 1000, width: 800, height: 600, durationMs: null, hasThumbnail: true, uploadedByName: "Test Owner", createdAt: "2026-01-10T09:00:00.000Z", expiresAt: null, logoSlot: null, photoLabel: null, productId: null };
const clip = { ...photo, id: VIDEO, kind: "generated_video", name: "Tote in the rain", mimeType: "video/mp4", width: 720, height: 1280, durationMs: 10_000 };
const DRAFT = { id: "d1", version: 1, text: "### Clip 1\nRain runs down the tote.", fileId: VIDEO, pageId: null, preview: false, pictures: [], posts: [], credits: 180, createdAt: "2026-01-12T09:00:00.000Z" };
const task = (extra: object = {}) => ({ taskId: "t1", role: "video", campaignId: null, campaignTitle: null, chatId: null, approvedAutomatically: false, what: "", status: "queued", error: null, changeNote: null, changePicture: null, make: "video", shape: "tall", sourceFileIds: ["tote"], cleanFileIds: [], videoFrom: "pictures", scenes: null, sceneFileId: null, faceFileIds: [], full: false, draft: null, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });

/** The API around the editor: the site, no run of the fill, the files (videos apart from pictures) and what a video takes. */
const mock = (over: Parameters<typeof mockApi>[0] = {}, videos: object[] = []) =>
  mockApi({
    "GET /v1/flags": () => ok({ agents: true, ai_video: true }),
    [`GET ${SITE}`]: () => ok(site()),
    [`GET ${SITE}/fill`]: () => ok({ latest: null }),
    [`GET ${STORE}/preview`]: () => ok({ url: `https://preview.stores.test/${"a".repeat(43)}` }),
    [`GET ${STORE}`]: () => ok({ state: "published" }),
    [`GET ${FILES}`]: (request) => {
      const items = new URL(request.url).searchParams.get("kind") === "generated_video" ? videos : [photo];
      return ok({ items, total: items.length, page: 1, pageSize: 50, workspaceBytes: 0, canManage: true });
    },
    [`GET ${TEAM}/video-work/options`]: () => ok({ available: true, picturesMax: 6, secondsPerPicture: 5, product: { available: true, maxPhotos: 4, recommendedPhotos: 4, scenesDefault: 1, scenesMax: 3, secondsPerScene: 5 }, shapes: [{ id: "tall", width: 720, height: 1280 }, { id: "square", width: 960, height: 960 }, { id: "wide", width: 1280, height: 720 }] }),
    ...over,
  });
const open = async () => {
  await renderWithRouter(<EditorPage workspaceId="w1" leftBytes={null} back={(label) => <a href="/website">{label}</a>} />);
  fireEvent.click(await screen.findByRole("button", { name: "Home: opening" }));
};
const window_ = () => screen.findByRole("dialog", { name: "Ask your Videographer" });
const again = () => act(() => queryClient.invalidateQueries({ queryKey: ["workspaces", "w1", "team"] }));

/** docs/features/sites/editor.md, "A video"; docs/features/videos.md, "On the store" */
describe("asking the Videographer from the site's editor", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("asks for a video beside the setting, follows it, and approving puts it in the setting, public at once", async () => {
    let now: object = task();
    const videos: object[] = [];
    const requests = mock(
      {
        [`POST ${TEAM}/video-work`]: () => ok(now, 201),
        [`GET ${TEAM}/tasks/t1`]: () => ok(now),
        [`POST ${TEAM}/tasks/t1/approve`]: () => {
          now = task({ status: "approved", draft: DRAFT });
          videos.push(clip);
          return ok(now);
        },
        [`PATCH ${SITE}`]: () => ok(site({ videos: { [VIDEO]: { width: 720, height: 1280, durationMs: 10_000, sound: false, poster: null } } })),
      },
      videos,
    );
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Ask the Videographer" }));
    const asking = await window_();
    fireEvent.click(await within(asking).findByRole("button", { name: "Add pictures" }));
    const library = (await screen.findAllByRole("dialog")).at(-1)!;
    fireEvent.click(await within(library).findByRole("checkbox", { name: "tote.jpg" }));
    fireEvent.click(within(library).getByRole("button", { name: /^Add 1 picture/ }));
    fireEvent.click(within(asking).getByRole("button", { name: "Ask the Videographer" }));

    // The work moves; the window is closed and the setting says a video is on its way.
    expect(await within(asking).findByText(/^Your team is making it/)).toBeInTheDocument();
    fireEvent.keyDown(asking, { key: "Escape" });
    expect(await screen.findByText("Your team is making a video for this place.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(KEY)).toBe("t1");
    // Nothing of the store has changed.
    expect(requests.some((request) => request.method === "PATCH")).toBe(false);

    now = task({ status: "in_review", draft: DRAFT });
    await again();
    expect(await screen.findByText("A video for this place is ready for you to review.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review the video" }));
    const review = await window_();
    // Said before approving: this store is public.
    expect(await within(review).findByText("Your store is public: approving puts this video here, and visitors see it at once.")).toBeInTheDocument();
    expect(within(review).getByLabelText("The video")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "PATCH")).toBe(false);

    fireEvent.click(within(review).getByRole("button", { name: "Approve: Video" }));
    // The setting takes it by the editor's own save, at once.
    await waitFor(() => expect(requests.some((request) => request.method === "PATCH")).toBe(true));
    const sent = (await requests.find((request) => request.method === "PATCH")!.json()) as { changes: Record<string, unknown> };
    expect(sent.changes).toEqual({ "home.hero.video": VIDEO });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // It is the one chosen in the list, and the setting waits on nothing.
    expect(await screen.findByRole("button", { name: "Tote in the rain, 0:10" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText(/video for this place/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask the Videographer" })).toBeInTheDocument();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it("still knows of its ask after the page is read again, and says a draft store is not public", async () => {
    window.sessionStorage.setItem(KEY, "t2");
    mock({ [`GET ${STORE}`]: () => ok({ state: "draft" }), [`GET ${TEAM}/tasks/t2`]: () => ok(task({ taskId: "t2", status: "in_review", draft: DRAFT })) });
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Review the video" }));
    expect(await within(await window_()).findByText("Approving puts this video here. Your store is a draft: nobody sees it until you publish.")).toBeInTheDocument();
  });

  it("says a video that was not made, where it was asked for", async () => {
    window.sessionStorage.setItem(KEY, "t3");
    mock({ [`GET ${TEAM}/tasks/t3`]: () => ok(task({ taskId: "t3", status: "failed", error: "failed" })) });
    await open();
    expect(await screen.findByText("The video asked for this place was not made.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See how it's going" }));
    const dialog = await window_();
    expect(await within(dialog).findByText("The video was not made. Run it again, or discard it and ask for another.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Run task Video again" })).toBeInTheDocument();
  });

  it("with videos switched off it says so and offers no ask; the videos made can still be chosen", async () => {
    mock({ "GET /v1/flags": () => ok({ agents: true, ai_video: false }) }, [clip]);
    await open();
    expect(await screen.findByRole("button", { name: "Tote in the rain, 0:10" })).toBeInTheDocument();
    expect(await screen.findByText("Your team can't make videos yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the Videographer's page" })).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    window.sessionStorage.setItem(KEY, "t4");
    mock({ [`GET ${TEAM}/tasks/t4`]: () => ok(task({ taskId: "t4", status: "working" })) });
    await renderWithRouter(<EditorPage workspaceId="w1" leftBytes={null} back={(label) => <a href="/website">{label}</a>} />);
    fireEvent.click(await screen.findByRole("button", { name: essential.groups.find((group) => group.key === "hero")?.label.ar ?? /./ }));
    expect(await screen.findByText("فريقك بيعمل فيديو للمكان ده.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "شوف وصل لفين" })).toBeInTheDocument();
  });

  it("a picture added to the files from the window does not start the editor again under it", async () => {
    const requests = mock();
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Ask the Videographer" }));
    const asking = await window_();
    // What an upload in the library does once the file is stored.
    await act(() => filesChanged("w1"));
    expect(requests.filter((request) => request.method === "GET" && new URL(request.url).pathname === SITE)).toHaveLength(1);
    expect(asking).toBeInTheDocument();
    // Behind the window, the group is still open.
    expect(screen.getByRole("button", { name: "Home: opening", hidden: true })).toHaveAttribute("aria-expanded", "true");
  });
});
