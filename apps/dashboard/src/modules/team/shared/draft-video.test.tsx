import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount } from "@/test/me-fixtures";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { DraftVideo } from "./draft-video";
import { TaskWorkCard } from "./task-work";
import type { TaskWork } from "./task.service";

const DRAFT = { id: "d1", version: 2, text: "### Clip 1\nA slow push in.", fileId: "v1", pageId: null, preview: false, pictures: [], posts: [], sound: null, leftOff: [], credits: 0, createdAt: "2026-01-12T09:00:00.000Z" };
/** A campaign's video: a task of its plan, made of the Designer's pictures, naming no shape. */
const planned = (extra: object = {}) =>
  ({ taskId: "t1", role: "video", campaignId: "c1", campaignTitle: "Winter launch", chatId: null, replacedById: null, approvedAutomatically: false, what: "A short video of the gift sets", status: "in_review", error: null, changeNote: null, changePicture: null, make: "video", shape: null, sourceFileIds: [], cleanFileIds: [], brief: null, direction: null, faceFileIds: [], full: false, soundChangeable: false, changeSound: false, draft: DRAFT, updatedAt: "2026-01-12T09:00:00.000Z", ...extra }) as TaskWork;
const show = (ui: React.ReactElement) => renderWithRouter(ui, "/w/w1/team");

/** docs/features/videos.md, Review */
describe("a video draft", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("a campaign's video is a task of its plan: called by what was asked, played, approved or sent back, never discarded", async () => {
    mockApi({});
    await show(<TaskWorkCard workspaceId="w1" work={planned()} />);
    const card = screen.getByRole("article", { name: "A short video of the gift sets" });
    expect(within(card).getByRole("link", { name: "Winter launch" })).toHaveAttribute("href", "/w/w1/campaigns/c1/plan");
    // Tall when its plan names no shape.
    expect(within(card).getByLabelText("The video").parentElement).toHaveClass("aspect-[9/16]");
    expect(within(card).getByRole("list", { name: "What moves in each clip" })).toHaveTextContent("Clip 1: A slow push in.");
    // Made of the Designer's pictures: none of its own to show, and nothing about Files.
    expect(within(card).queryByRole("list", { name: /Pictures it is made of/ })).not.toBeInTheDocument();
    expect(within(card).queryByText(/keep it in your Files/)).not.toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Approve: A short video of the gift sets" })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Ask for changes: A short video of the gift sets" })).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: /Discard/ })).not.toBeInTheDocument();
  });

  it("a video that stopped for a person's face says so and which pictures; its pictures are shown in its storyboard, scene by scene", async () => {
    mockApi({});
    const scenes = ["a", "b", "c"].map((fileId) => ({ kind: "picture", fileId, picture: null, line: "" }));
    await show(<TaskWorkCard workspaceId="w1" work={planned({ campaignId: null, campaignTitle: null, status: "failed", error: "picture_has_face", sourceFileIds: ["a", "b", "c"], faceFileIds: ["a", "c"], brief: { video: { shape: "tall", loop: false, note: "", scenes } }, draft: null })} />);
    expect(screen.getByRole("status")).toHaveTextContent("A picture shows a person's face, so no video was made: your team makes videos without people's faces. Discard this and ask again with pictures that show no face. With a face: Picture 1, Picture 3.");
    const decided = screen.getByRole("region", { name: "What was decided" });
    expect(within(decided).getByText("Tall · Scenes: 3")).toBeInTheDocument();
    expect(within(within(decided).getByRole("list", { name: "Scenes" })).getAllByRole("listitem").map((row) => row.textContent)).toEqual(["1.A picture brought to life", "2.A picture brought to life", "3.A picture brought to life"]);
    expect(["Picture 1", "Picture 2", "Picture 3"].map((name) => within(decided).getByTitle(name).getAttribute("href"))).toEqual([expect.stringContaining("/files/a/"), expect.stringContaining("/files/b/"), expect.stringContaining("/files/c/")]);
    // In its storyboard: not listed a second time under it.
    expect(screen.queryByRole("list", { name: /Pictures it is made of/ })).not.toBeInTheDocument();
  });

  it("a draft says what it was made to: the campaign's direction and what was decided for the task, open while short", async () => {
    mockApi({});
    const brief = { pictures: [{ shows: "The tote on a wooden shelf", product: "Classic tote", photos: ["p1"], format: "square" }, { shows: "A hand holding the mug", product: null, photos: [], format: null }] };
    await show(<TaskWorkCard workspaceId="w1" work={planned({ role: "designer", make: null, what: "Two pictures for the posts", direction: "Warm and quiet.\nOne thing to get across: a gift that lasts.", brief })} />);
    const card = screen.getByRole("article", { name: "Two pictures for the posts" });
    const decided = within(card).getByRole("region", { name: "What was decided" });
    expect(within(decided).getByRole("button", { name: "What was decided" })).toHaveAttribute("aria-expanded", "true");
    expect(within(decided).getByText("Direction:").parentElement).toHaveTextContent("Direction: Warm and quiet. One thing to get across: a gift that lasts.");
    expect(within(decided).getByText("Direction:")).toBeVisible();
    expect(Array.from(within(decided).getByRole("list", { name: "Pictures" }).children).map((row) => row.textContent)).toEqual(["1.The tote on a wooden shelfProduct: Classic tote · Square", "2.A hand holding the mug"]);
    expect(within(within(decided).getByRole("list", { name: "Photos of the product" })).getByTitle("Product photo 1")).toHaveAttribute("href", expect.stringContaining("/files/p1/"));
    // It closes and opens again under its heading.
    fireEvent.click(within(decided).getByRole("button", { name: "What was decided" }));
    expect(within(decided).getByRole("button", { name: "What was decided" })).toHaveAttribute("aria-expanded", "false");
    expect(within(decided).getByText("Direction:")).not.toBeVisible();
  });

  it("what was decided opens closed when it is long, and is not there when nothing was decided; a direction alone is said, in Arabic too", async () => {
    mockApi({});
    const sections = ["A hero with the offer", "The three sets", "What is in each", "Delivery", "Questions"];
    const long = await show(<TaskWorkCard workspaceId="w1" work={planned({ role: "web", make: null, brief: { page: { purpose: "Sell the gift sets", sections } } })} />);
    const decided = screen.getByRole("region", { name: "What was decided" });
    expect(within(decided).getByRole("button", { name: "What was decided" })).toHaveAttribute("aria-expanded", "false");
    expect(within(decided).getByText("Sell the gift sets")).not.toBeVisible();
    fireEvent.click(within(decided).getByRole("button", { name: "What was decided" }));
    expect(within(decided).getByText("What it is for:").parentElement).toHaveTextContent("What it is for: Sell the gift sets");
    expect(within(decided).getByText("Sell the gift sets")).toBeVisible();
    expect(within(within(decided).getByRole("list", { name: "Sections" })).getAllByRole("listitem").map((row) => row.textContent)).toEqual(sections.map((section, index) => `${String(index + 1)}.${section}`));
    long.unmount();

    // Neither a direction nor a brief, or a brief with nothing in it: nothing is said.
    const none = await show(<TaskWorkCard workspaceId="w1" work={planned({ brief: {} })} />);
    expect(screen.queryByRole("region", { name: "What was decided" })).not.toBeInTheDocument();
    none.unmount();

    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await show(<TaskWorkCard workspaceId="w1" work={planned({ direction: "دافي وهادي" })} />);
    const arabic = screen.getByRole("region", { name: "اللي اتقرر" });
    expect(within(arabic).getByText("الاتجاه:").parentElement).toHaveTextContent("الاتجاه: دافي وهادي");
  });

  it("a face found in pictures that are not the task's own (a campaign's) is said without naming one, in Arabic too", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({});
    await show(<TaskWorkCard workspaceId="w1" work={planned({ status: "failed", error: "picture_has_face", faceFileIds: ["x"], draft: null })} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^في صورة باين فيها وش حد، فالفيديو ما اتعملش: فريقك بيعمل الفيديوهات من غير وشوش ناس\. تجاهل الطلب ده واطلب تاني بصور مفيهاش وش\.$/);
  });

  it("a campaign's video that failed is run again from its card, through its plan, and is not discarded there", async () => {
    const requests = mockApi({ "POST /v1/workspaces/w1/campaigns/c1/plan/tasks/t1/retry": () => ok({}) });
    await show(<TaskWorkCard workspaceId="w1" work={planned({ status: "failed", error: "photo_missing", draft: null })} />);
    expect(screen.getByText("No draft was made. Run it again.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Discard/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Run task/ }));
    await waitFor(() => expect(requests.filter((r) => r.method === "POST")).toHaveLength(1));
  });

  it("a campaign's task that is paused says so with why, the way to settle it for who may, and can be run again", async () => {
    mockApi({ "GET /v1/auth/me": () => ok({ accounts: [meAccount({ plan: "none" })], workspaces: [{ id: "w1", accountId: "a1" }] }) });
    await show(<TaskWorkCard workspaceId="w1" work={planned({ status: "queued", error: "plan_required", draft: null })} />);
    const card = screen.getByRole("article", { name: "A short video of the gift sets" });
    expect(within(card).getByText("Paused")).toBeInTheDocument();
    expect(within(card).queryByText("Queued")).not.toBeInTheDocument();
    expect(within(card).getByText("Your AI credits are used up. It goes on once you choose a plan or add credits.")).toBeInTheDocument();
    expect(await within(card).findByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
    expect(within(card).getByRole("button", { name: /^Run task/ })).toBeInTheDocument();
  });

  it("a video asked for directly that failed is run again or discarded here", async () => {
    mockApi({});
    await show(<TaskWorkCard workspaceId="w1" work={planned({ campaignId: null, campaignTitle: null, what: "Slow and calm", status: "failed", error: "failed", draft: null, sourceFileIds: ["p1"] })} />);
    const card = screen.getByRole("article", { name: "Video" });
    // Named by what it makes, the person's note under it.
    expect(within(card).getByText("Slow and calm")).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Run task Video again" })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Discard: Video" })).toBeInTheDocument();
  });

  it("says what the draft used once it is made, and nothing where nothing was charged", async () => {
    mockApi({});
    const shown = await show(<TaskWorkCard workspaceId="w1" work={planned({ draft: { ...DRAFT, credits: 1240 } })} />);
    expect(screen.getByText("Credits this draft used: 1,240")).toBeInTheDocument();
    shown.unmount();
    await show(<TaskWorkCard workspaceId="w1" work={planned()} />);
    expect(screen.queryByText(/Credits this draft used/)).not.toBeInTheDocument();
  });

  it("shows a text with no clip heading as it was written", async () => {
    mockApi({});
    await show(<TaskWorkCard workspaceId="w1" work={planned({ draft: { ...DRAFT, text: "The camera moves slowly." } })} />);
    expect(screen.queryByRole("list", { name: "What moves in each clip" })).not.toBeInTheDocument();
    expect(screen.getByText("The camera moves slowly.")).toBeInTheDocument();
  });

  it("holds the player's room while the video arrives, in its shape", async () => {
    await show(<DraftVideo workspaceId="w1" fileId="v1" shape="wide" />);
    const player = screen.getByLabelText("The video");
    expect(player.parentElement).toHaveClass("aspect-video");
    expect(screen.getByRole("status")).toHaveTextContent("Getting the video");
    fireEvent.loadedMetadata(player);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(player).toHaveAttribute("playsinline");
    expect(player).toHaveAttribute("preload", "metadata");
  });

  it("says when the file is gone, and when it cannot be played", async () => {
    const { unmount } = await show(<DraftVideo workspaceId="w1" fileId={null} shape="square" />);
    expect(screen.getByRole("alert")).toHaveTextContent("The video is no longer in your files.");
    expect(screen.queryByRole("link", { name: "Download the video" })).not.toBeInTheDocument();
    unmount();

    await show(<DraftVideo workspaceId="w1" fileId="v1" shape="square" />);
    fireEvent.error(screen.getByLabelText("The video"));
    expect(screen.getByRole("alert")).toHaveTextContent("The video can't be played here. It may no longer be in your files.");
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({});
    await show(<TaskWorkCard workspaceId="w1" work={planned({ campaignId: null, campaignTitle: null, what: "", sourceFileIds: ["p1", "p2"] })} />);
    const card = screen.getByRole("article", { name: "فيديو" });
    expect(within(card).getByLabelText("الفيديو")).toBeInTheDocument();
    expect(within(card).getByRole("list", { name: "الحركة في كل لقطة" })).toHaveTextContent("اللقطة 1: A slow push in.");
    expect(within(card).getByRole("list", { name: "الصور اللي اتعمل منها (2)" })).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: "نزّل الفيديو" })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "وافق: فيديو" })).toBeInTheDocument();
  });
});
