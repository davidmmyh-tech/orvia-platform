import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { meAccount, meUsage } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { CalendarPage } from "./calendar.page";

const base = "/v1/workspaces/w1/posts";
const now = new Date();
/** A day of the month on screen, at 09:30 of the person's clock. */
const on = (day: number) => new Date(now.getFullYear(), now.getMonth(), day, 9, 30).toISOString();
const post = (id: string, text: string, day: number, extra: object = {}) => ({ id, campaignId: "c1", campaignTitle: "Winter launch", channel: "instagram", caption: text, callToAction: null, hashtags: [], fileId: null, scheduledAt: on(day), createdAt: "2026-01-10T09:00:00.000Z", publish: { state: "scheduled", reason: null, publishedAt: null, url: null, storeLink: false }, ...extra });
const page = () => renderWithRouter(<CalendarPage workspaceId="w1" />, "/w/w1/calendar");

describe("CalendarPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the month's posts on their days, and no list beside it", async () => {
    mockApi({ [`GET ${base}`]: () => ok({ posts: [post("p1", "Gift sets are here.", 15, { callToAction: "Shop now.", hashtags: ["gifts", "winter"] }), post("p2", "Free delivery in December.", 16, { channel: null })] }) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "Calendar" })).toBeInTheDocument();
    const grid = screen.getByRole("grid");
    expect(within(grid).getAllByRole("columnheader")).toHaveLength(7);
    const days = within(grid).getAllByRole("gridcell").filter((cell) => within(cell).queryByRole("button"));
    expect(days).toHaveLength(2);
    expect(days[0]).toHaveAccessibleName(new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" }).format(new Date(on(15))));
    expect(within(days[0]!).getByRole("button", { name: "Open the post: Gift sets are here." })).toHaveTextContent(/^Instagram9:30/);
    // Only where and when: the words are in the post's window.
    expect(within(days[0]!).queryByText(/Gift sets are here/)).not.toBeInTheDocument();
    expect(within(days[1]!).getByRole("button")).toHaveTextContent(/No channel yet/);
    expect(screen.queryByText(/To schedule/)).not.toBeInTheDocument();
  });

  it("turns the month and asks for those days; Today comes back", async () => {
    const all = mockApi({ [`GET ${base}`]: () => ok({ posts: [post("p2", "Free delivery", 15)] }), "GET /v1/flags": () => ok({ social_publishing: true }) });
    const requests = { get list() { return all.filter((request) => new URL(request.url).pathname === base); } };
    await page();
    const title = (date: Date) => new Intl.DateTimeFormat("en", { month: "long", year: "numeric", numberingSystem: "latn" }).format(date);
    expect(await screen.findByRole("heading", { level: 2, name: title(now) })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    expect(await screen.findByRole("heading", { level: 2, name: title(next) })).toBeInTheDocument();
    await waitFor(() => expect(requests.list).toHaveLength(2));
    const asked = new URL(requests.list[1]!.url).searchParams;
    expect(new Date(asked.get("from")!).getTime()).toBeLessThanOrEqual(next.getTime());
    expect(new Date(asked.get("to")!).getTime()).toBeGreaterThan(next.getTime());
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(await screen.findByRole("heading", { level: 2, name: title(now) })).toBeInTheDocument();
  });

  it("opens a post in full; saving sends its text and the instant of its day and time", async () => {
    let sent: { channel: string | null; caption: string; callToAction: string | null; hashtags: string[]; scheduledAt: string } | null = null;
    const scheduled = post("p1", "Gift sets are here.", 15, { fileId: "f1", callToAction: "Shop now.", hashtags: ["gifts"] });
    mockApi({
      [`GET ${base}`]: () => ok({ posts: [sent ? { ...scheduled, ...sent } : scheduled] }),
      [`PUT ${base}/p1`]: async (request) => {
        sent = (await request.json()) as typeof sent;
        return ok({ ...scheduled, ...sent });
      },
    });
    await page();
    // The post stands in the month, and in the list a narrow page shows in its place.
    fireEvent.click(within(await screen.findByRole("grid")).getByRole("button", { name: "Open the post: Gift sets are here." }));
    const dialog = await screen.findByRole("dialog", { name: "Post" });
    expect(within(dialog).getByRole("combobox", { name: "Channel" })).toHaveTextContent("Instagram");
    expect(within(dialog).getByLabelText("Call to action")).toHaveValue("Shop now.");
    expect(within(dialog).getByLabelText("Hashtags")).toHaveValue("#gifts");
    expect(within(dialog).getByRole("link", { name: "Winter launch" })).toHaveAttribute("href", "/w/w1/campaigns/c1");
    expect(within(dialog).getByRole("link", { name: /The post's picture/ })).toHaveAttribute("href", expect.stringContaining("/files/f1/content"));
    expect(within(dialog).getByText(/Your Social manager chose this day/)).toBeInTheDocument();
    const text = within(dialog).getByLabelText("Caption");
    expect(text).toHaveValue("Gift sets are here.");
    fireEvent.change(text, { target: { value: " " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(text).toHaveAttribute("aria-invalid", "true"));
    expect(sent).toBeNull();
    fireEvent.change(text, { target: { value: "Gift sets are here, at last." } });
    fireEvent.change(within(dialog).getByLabelText("Call to action"), { target: { value: " " } });
    fireEvent.change(within(dialog).getByLabelText("Hashtags"), { target: { value: "#gifts  winter, #" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toEqual({ channel: "instagram", caption: "Gift sets are here, at last.", callToAction: null, hashtags: ["#gifts", "winter"], scheduledAt: on(15) }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(screen.getByRole("grid")).findByRole("button", { name: "Open the post: Gift sets are here, at last." })).toBeInTheDocument();
  });

  it("shows how each post's way out went; one that went out can no longer be changed", async () => {
    mockApi({
      [`GET ${base}`]: () =>
        ok({
          posts: [
            post("p1", "Out already", 15, { publish: { state: "published", reason: null, publishedAt: on(15), url: "https://social.example.test/instagram/1", storeLink: false } }),
            post("p2", "Needs an account", 16, { publish: { state: "scheduled", reason: "no_account", publishedAt: null, url: null, storeLink: false } }),
          ],
        }),
      // Its numbers, from analytics: read once its channel has been.
      "GET /v1/workspaces/w1/analytics/own-posts/p1": () => apiError(404, "not_found"),
    });
    await page();
    const grid = await screen.findByRole("grid");
    // The border says how it went (green published, yellow something in its way), a word says it to a screen reader, and the tooltip says why.
    const out = within(grid).getByRole("button", { name: "Open the post: Out already" });
    const blocked = within(grid).getByRole("button", { name: "Open the post: Needs an account" });
    expect(out).toHaveTextContent(/Published$/);
    expect(out).toHaveClass("border-2", "border-tone-ok-foreground");
    expect(blocked).toHaveTextContent(/Needs a fix$/);
    expect(blocked).toHaveClass("border-2", "border-brand-yellow");
    fireEvent.focus(blocked);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("This post will not go out as it is. Its channel has no connected account.");
    fireEvent.blur(blocked);

    fireEvent.click(within(grid).getByRole("button", { name: "Open the post: Out already" }));
    let dialog = await screen.findByRole("dialog", { name: "Post" });
    expect(within(dialog).getByText(/^Published on /)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "View the post" })).toHaveAttribute("href", "https://social.example.test/instagram/1");
    expect(await within(dialog).findByText(/Its numbers have not been read yet/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Caption")).toHaveAttribute("readonly");
    expect(within(dialog).queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    fireEvent.click(within(grid).getByRole("button", { name: "Open the post: Needs an account" }));
    dialog = await screen.findByRole("dialog", { name: "Post" });
    expect(within(dialog).getByText(/This post will not go out as it is\. Its channel has no connected account\./)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Open channels" })).toHaveAttribute("href", "/w/w1/channels");
    // Only a post that went out has numbers.
    expect(within(dialog).queryByRole("region", { name: "How it is doing" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("says once that posting needs a plan: the posts that wait for it when there are some, else what going live needs", async () => {
    const NOTICE = "Connecting accounts and posting need a plan that includes marketing.";
    const none = () => meAccount({ plan: "none", usage: meUsage({ plan: "none", includesMarketing: false }) });
    const waiting = { publish: { state: "scheduled", reason: "plan_required", publishedAt: null, url: null, storeLink: false } };
    mockApi({ [`GET ${base}`]: () => ok({ posts: [post("p1", "Needs a plan", 16, waiting)] }) });
    const counted = await renderWithRouter(<CalendarPage workspaceId="w1" account={none()} />, "/w/w1/calendar");
    expect(await screen.findByText("Waiting for a plan that includes marketing: 1")).toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Choose a plan" })).toHaveLength(1);
    counted.unmount();
    queryClient.clear();

    mockApi({ [`GET ${base}`]: () => ok({ posts: [] }) });
    await renderWithRouter(<CalendarPage workspaceId="w1" account={none()} />, "/w/w1/calendar");
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Choose a plan" })).toHaveLength(1);
  });

  it("a scheduled post whose account may not post says it needs a plan that includes marketing", async () => {
    mockApi({
      [`GET ${base}`]: () =>
        ok({ posts: [post("p1", "Needs a plan", 16, { publish: { state: "scheduled", reason: "plan_required", publishedAt: null, url: null, storeLink: false } })] }),
    });
    await page();
    const blocked = within(await screen.findByRole("grid")).getByRole("button", { name: "Open the post: Needs a plan" });
    fireEvent.focus(blocked);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("This post will not go out as it is. Posting needs a plan that includes marketing.");
  });

  it("counts the posts that will not go out above the month, says why under each on the narrow page, and gives the owner the way to a plan in the post's window", async () => {
    const blocked = (reason: string) => ({ publish: { state: "scheduled", reason, publishedAt: null, url: null, storeLink: false } });
    mockApi({ [`GET ${base}`]: () => ok({ posts: [post("p1", "Needs a plan", 16, blocked("plan_required")), post("p2", "Needs a channel", 17, blocked("no_account")), post("p3", "Fine", 18)] }), "GET /v1/flags": () => ok({ social_publishing: true }) });
    await renderWithRouter(<CalendarPage workspaceId="w1" account={meAccount({ plan: "none" })} />, "/w/w1/calendar");
    expect(await screen.findByText("2 posts in this month will not go out as they are")).toBeInTheDocument();
    expect(screen.getByText("Waiting for a plan that includes marketing: 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open channels" })).toHaveAttribute("href", "/w/w1/channels");
    // With no hover, the reason is text under the post (the list a phone shows).
    expect(screen.getByText("This post will not go out as it is. Posting needs a plan that includes marketing.")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("grid")).getByRole("button", { name: "Open the post: Needs a plan" }));
    const dialog = await screen.findByRole("dialog", { name: "Post" });
    expect(await within(dialog).findByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
  });

  it("a post that was not sent says why; sending it again shows what became of it, or why it was refused", async () => {
    let state: "failed" | "published" = "failed";
    let refuse = true;
    const failed = () => post("p1", "Try me", 15, { publish: state === "failed" ? { state: "failed", reason: "channel_refused", publishedAt: null, url: null } : { state: "published", reason: null, publishedAt: on(15), url: null } });
    mockApi({
      [`GET ${base}`]: () => ok({ posts: [failed()] }),
      [`POST ${base}/p1/publish`]: () => {
        if (refuse) return apiError(403, "social_closed");
        state = "published";
        return ok(failed());
      },
    });
    await page();
    const grid = await screen.findByRole("grid");
    expect(within(grid).getByRole("button", { name: "Open the post: Try me" })).toHaveTextContent(/Not sent$/);
    expect(within(grid).getByRole("button", { name: "Open the post: Try me" })).toHaveClass("border-2", "border-error");
    fireEvent.click(within(grid).getByRole("button", { name: "Open the post: Try me" }));
    const dialog = await screen.findByRole("dialog", { name: "Post" });
    expect(within(dialog).getByText(/This post was not sent\. The channel refused it\./)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Send it now" }));
    expect(await within(dialog).findByText("Publishing to your channels isn't open yet.")).toBeInTheDocument();
    refuse = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Send it now" }));
    expect(await within(dialog).findByText(/^Published on /)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Send it now" })).not.toBeInTheDocument();
  });

  it("removing a post asks once more, and says why when it failed", async () => {
    let fail = true;
    let gone = false;
    const requests = mockApi({
      [`GET ${base}`]: () => ok({ posts: gone ? [] : [post("p2", "Free delivery", 15)] }),
      [`DELETE ${base}/p2`]: () => {
        if (fail) return apiError(403, "team_closed");
        gone = true;
        return { status: 204 };
      },
    });
    await page();
    fireEvent.click(within(await screen.findByRole("grid")).getByRole("button", { name: "Open the post: Free delivery" }));
    const dialog = await screen.findByRole("dialog", { name: "Post" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(within(dialog).getByText(/Remove this post\?/)).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "DELETE")).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove the post" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove the post" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByRole("heading", { level: 2, name: "No posts yet" })).toBeInTheDocument();
  });

  it("says what brings posts here when there are none, and when the calendar did not load", async () => {
    let fail = true;
    mockApi({ [`GET ${base}`]: () => (fail ? apiError(403, "forbidden") : ok({ posts: [] })) });
    await page();
    expect(await screen.findByText("The calendar did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 2, name: "No posts yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ask in the Team chat" })).toHaveAttribute("href", "/w/w1");
  });

  describe("a post's video", () => {
    const VIDEO = { fileId: "v1", width: 720, height: 1280, durationMs: 10_000 };
    type Sent = { caption: string; scheduledAt: string; video?: boolean };
    /** A post whose campaign has a video; the API takes it off and puts it back, unless told to refuse. */
    const withVideo = (extra: object = {}) => {
      const state = { on: true, refuse: false, sent: [] as Sent[] };
      const current = () => post("p1", "Gift sets are here.", 15, { fileId: "f1", video: state.on ? VIDEO : null, videoAvailable: true, ...extra });
      mockApi({
        [`GET ${base}`]: () => ok({ posts: [current()] }),
        [`PUT ${base}/p1`]: async (request) => {
          const body = (await request.json()) as Sent;
          state.sent.push(body);
          if (state.refuse) return apiError(409, "post_published");
          if (body.video !== undefined) state.on = body.video;
          return ok(current());
        },
      });
      return state;
    };
    const opened = async (name = "Open the post: Gift sets are here.", title = "Post") => {
      await page();
      fireEvent.click(within(await screen.findByRole("grid")).getByRole("button", { name }));
      return screen.findByRole("dialog", { name: title });
    };

    it("is marked on its day, and shown in the post's window with its length, beside the picture that is its cover", async () => {
      withVideo();
      await page();
      const chip = within(await screen.findByRole("grid")).getByRole("button", { name: "Open the post: Gift sets are here." });
      expect(chip).toHaveTextContent(/^InstagramVideo9:30/);
      fireEvent.click(chip);
      const dialog = await screen.findByRole("dialog", { name: "Post" });
      const player = within(dialog).getByLabelText("The post's video");
      expect(player).toHaveAttribute("src", expect.stringMatching(/\/files\/v1\/content$/));
      expect(player).toHaveAttribute("poster", expect.stringContaining("/files/v1/content?variant=thumbnail"));
      expect(player).toHaveAttribute("controls");
      expect(player).not.toHaveAttribute("autoplay");
      expect(within(dialog).getByText(/This post goes out as a video, 10 seconds long\. Its picture is the video's cover/)).toBeInTheDocument();
      expect(within(dialog).getByRole("link", { name: /The post's picture/ })).toBeInTheDocument();
      // A video the browser cannot play says so in the player's place.
      fireEvent.error(player);
      expect(await within(dialog).findByRole("alert")).toHaveTextContent("The video can't be played here.");
    });

    it("is taken off so the picture goes out, and put back; the post is sent as it is stored, whatever is typed", async () => {
      const state = withVideo();
      const dialog = await opened();
      fireEvent.change(within(dialog).getByLabelText("Caption"), { target: { value: "Typed and not saved" } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Post the picture instead" }));
      expect(await within(dialog).findByText(/Your campaign has a video for this post\./)).toBeInTheDocument();
      expect(within(dialog).queryByLabelText("The post's video")).not.toBeInTheDocument();
      expect(state.sent).toEqual([{ channel: "instagram", caption: "Gift sets are here.", callToAction: null, hashtags: [], scheduledAt: on(15), video: false }]);
      // The window stays open, with what was typed.
      expect(within(dialog).getByLabelText("Caption")).toHaveValue("Typed and not saved");

      fireEvent.click(within(dialog).getByRole("button", { name: "Put the video back" }));
      expect(await within(dialog).findByLabelText("The post's video")).toBeInTheDocument();
      expect(state.sent[1]).toMatchObject({ video: true });
      // Saving the form says nothing of the video: it stays as it is.
      fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(state.sent).toHaveLength(3));
      expect(state.sent[2]).toEqual({ channel: "instagram", caption: "Typed and not saved", callToAction: null, hashtags: [], scheduledAt: on(15) });
    });

    it("says when the change was refused, and offers only to take the video off a post with no picture", async () => {
      const state = withVideo({ fileId: null });
      state.refuse = true;
      const dialog = await opened();
      expect(within(dialog).queryByRole("button", { name: "Post the picture instead" })).not.toBeInTheDocument();
      expect(within(dialog).getByText("This post goes out as a video, 10 seconds long.")).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole("button", { name: "Take the video off" }));
      expect(await within(dialog).findByText(/The video was not changed\./)).toBeInTheDocument();
      expect(within(dialog).getByLabelText("The post's video")).toBeInTheDocument();
    });

    it("says what stands in a video's way; a post that went out shows its video and offers no change; one with no video for it shows nothing", async () => {
      const blocked = { state: "scheduled", reason: "video_too_long", publishedAt: null, url: null, storeLink: false };
      mockApi({
        [`GET ${base}`]: () =>
          ok({
            posts: [
              post("p1", "Too long", 15, { video: VIDEO, videoAvailable: true, publish: blocked }),
              post("p2", "Out already", 16, { video: VIDEO, videoAvailable: true, publish: { state: "published", reason: null, publishedAt: on(16), url: null, storeLink: false } }),
              post("p3", "Sent with its picture", 17, { video: null, videoAvailable: true, publish: { state: "published", reason: null, publishedAt: on(17), url: null, storeLink: false } }),
              post("p4", "No video", 18, { video: null, videoAvailable: false }),
              post("p5", "Refused", 19, { video: VIDEO, videoAvailable: true, publish: { ...blocked, state: "failed", reason: "video_not_taken" } }),
            ],
          }),
      });
      await page();
      const grid = await screen.findByRole("grid");
      const open = async (name: string) => {
        fireEvent.click(within(grid).getByRole("button", { name: `Open the post: ${name}` }));
        return screen.findByRole("dialog", { name: "Post" });
      };
      const close = async (dialog: HTMLElement) => {
        fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      };
      let dialog = await open("Too long");
      expect(within(dialog).getByText(/This post will not go out as it is\. Its video is longer or shorter than this channel takes\. You can take the video off below\./)).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Take the video off" })).toBeInTheDocument();
      await close(dialog);
      dialog = await open("Out already");
      expect(within(dialog).getByLabelText("The post's video")).toBeInTheDocument();
      expect(within(dialog).queryByRole("button", { name: "Take the video off" })).not.toBeInTheDocument();
      await close(dialog);
      for (const name of ["Sent with its picture", "No video"]) {
        dialog = await open(name);
        expect(within(dialog).queryByLabelText("The post's video")).not.toBeInTheDocument();
        expect(within(dialog).queryByRole("button", { name: "Put the video back" })).not.toBeInTheDocument();
        await close(dialog);
      }
      dialog = await open("Refused");
      expect(within(dialog).getByText(/This post was not sent\. This channel did not take its video\./)).toBeInTheDocument();
    });

    it("works in Arabic", async () => {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
      const state = withVideo();
      const dialog = await opened("افتح المنشور: Gift sets are here.", "منشور");
      expect(within(dialog).getByLabelText("فيديو المنشور")).toBeInTheDocument();
      expect(within(dialog).getByText(/المنشور ده هينزل فيديو، مدته 10 ثانية\./)).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole("button", { name: "انشر الصورة بداله" }));
      expect(await within(dialog).findByRole("button", { name: "رجّع الفيديو" })).toBeInTheDocument();
      expect(state.sent[0]).toMatchObject({ video: false });
    });
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => ok({ posts: [post("p2", "توصيل مجاني", 15)] }) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "التقويم" })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("grid")).getByRole("button", { name: "افتح المنشور: توصيل مجاني" }));
    expect(await screen.findByRole("dialog", { name: "منشور" })).toBeInTheDocument();
  });
});
