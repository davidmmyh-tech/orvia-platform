import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { VideoPicker } from "./video-picker";

const FILES = "/v1/workspaces/w1/files";
const video = (id: string, extra: object = {}) => ({
  id,
  kind: "generated_video",
  name: `${id}.mp4`,
  description: null,
  mimeType: "video/mp4",
  sizeBytes: 4 * 1024 * 1024,
  width: 720,
  height: 1280,
  durationMs: 10_000,
  hasThumbnail: true,
  createdAt: "2026-12-20T10:00:00.000Z",
  expiresAt: null,
  uploadedByName: null,
  ...extra,
});
const list = (items: object[], extra: object = {}) => ({ items, total: items.length, page: 1, pageSize: 24, workspaceBytes: 0, canManage: true, ...extra });

/** docs/features/videos.md, "On the store"; sites/editor.md, "A video" */
describe("VideoPicker", () => {
  afterEach(() => vi.unstubAllGlobals());
  const show = (value: string | null, more: { onAskVideo?: () => void; pending?: "making" | "review" | "failed" | null; askClosed?: boolean } = {}) => {
    const onChange = vi.fn();
    return { onChange, shown: renderWithRouter(<VideoPicker id="v" workspaceId="w1" label="Opening" value={value} onChange={onChange} {...more} />) };
  };

  it("lists the team's videos by poster, name and length, and takes one, another, or none", async () => {
    const requests = mockApi({ [`GET ${FILES}`]: () => ok(list([video("rain"), video("sun", { name: null, durationMs: 65_000, hasThumbnail: false })])) });
    const { onChange, shown } = show("rain");
    await shown;
    expect(screen.getByRole("status")).toHaveTextContent("Loading your videos");

    const rain = await screen.findByRole("button", { name: "rain.mp4, 0:10" });
    // Only the videos the team made are asked for.
    expect(new URL(requests.find((request) => new URL(request.url).pathname === FILES)!.url).searchParams.get("kind")).toBe("generated_video");
    expect(rain).toHaveAttribute("aria-pressed", "true");
    expect(rain.querySelector("img")).toHaveAttribute("src", expect.stringContaining("/files/rain/content?variant=thumbnail"));
    const sun = screen.getByRole("button", { name: /^Video of .+2026, 1:05$/ });
    expect(sun).toHaveAttribute("aria-pressed", "false");
    expect(sun.querySelector("img")).toBeNull();

    fireEvent.click(sun);
    expect(onChange).toHaveBeenLastCalledWith("sun");
    fireEvent.click(screen.getByRole("button", { name: "Remove the video: Opening" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    // No way to ask from here was given: the way to the Videographer's page only.
    expect(screen.queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the Videographer's page" })).toHaveAttribute("href", "/w/w1/team/video");
  });

  it("says when the team has made none, with the way to the Videographer, and asks from here when it can", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(list([])) });
    const onAskVideo = vi.fn();
    await show(null, { onAskVideo }).shown;
    expect(await screen.findByText(/Your team hasn't made a video yet\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove the video: Opening" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the Videographer's page" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask the Videographer" }));
    expect(onAskVideo).toHaveBeenCalledOnce();
  });

  it("says when the chosen video is no longer in the files, and lets it be taken off", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(list([video("sun")])) });
    const { onChange, shown } = show("gone-one");
    await shown;
    expect(await screen.findByText("The video chosen here is no longer in your files. Choose another or remove it.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove the video: Opening" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("does not call a video gone while more than the newest are in the files, and says which are shown", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(list([video("sun")], { total: 30 })) });
    await show("an-older-one").shown;
    expect(await screen.findByText("Your 1 newest videos are shown.")).toBeInTheDocument();
    expect(screen.queryByText(/no longer in your files/)).not.toBeInTheDocument();
  });

  it("says when the videos cannot be read, and tries again", async () => {
    let fail = true;
    mockApi({ [`GET ${FILES}`]: () => (fail ? apiError(500, "internal_error") : ok(list([video("rain")]))) });
    await show(null).shown;
    // A server error is read once more before it is shown.
    expect(await screen.findByText("Your videos didn't load.", {}, { timeout: 4000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "rain.mp4, 0:10" })).toBeInTheDocument();
  });

  it("says a video asked for the place is on its way, ready or not made, and opens that work again", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(list([video("rain")])) });
    const onAskVideo = vi.fn();
    const first = show(null, { onAskVideo, pending: "making" });
    await first.shown;
    expect(await screen.findByText("Your team is making a video for this place.")).toHaveAttribute("role", "status");
    expect(screen.queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See how it's going" }));
    expect(onAskVideo).toHaveBeenCalledOnce();
    (await first.shown).unmount();

    const second = show(null, { onAskVideo, pending: "review" });
    await second.shown;
    expect(await screen.findByText("A video for this place is ready for you to review.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review the video" })).toBeInTheDocument();
    (await second.shown).unmount();

    await show(null, { onAskVideo, pending: "failed" }).shown;
    expect(await screen.findByText("The video asked for this place was not made.")).toBeInTheDocument();
  });

  it("with videos switched off it says so and offers no ask, but still opens one asked before", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(list([video("rain")])) });
    const onAskVideo = vi.fn();
    const off = show(null, { onAskVideo, askClosed: true });
    await off.shown;
    expect(await screen.findByText("Your team can't make videos yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask the Videographer" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the Videographer's page" })).toBeInTheDocument();
    (await off.shown).unmount();

    await show(null, { onAskVideo, askClosed: true, pending: "review" }).shown;
    expect(await screen.findByRole("button", { name: "Review the video" })).toBeInTheDocument();
    expect(screen.queryByText("Your team can't make videos yet.")).not.toBeInTheDocument();
  });
});
