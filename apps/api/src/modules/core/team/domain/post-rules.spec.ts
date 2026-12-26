import { type ChainTask, getsVideo, hashtagsOf, plannedDays, plannedInstant, POST_CAPTION_MAX, POST_HASHTAGS_MAX, POSTS_PER_DRAFT_MAX, splitPosts, type SplitPost, VIDEO_FIRST_CHANNELS, videoTaskFor } from "./post-rules";
import { ROLES } from "./roles";

const post = (over: Partial<SplitPost>): SplitPost => ({ channel: null, caption: "x", callToAction: null, hashtags: [], day: null, time: null, ...over });

describe("post rules", () => {
  it("reads a post written in the shape the Social manager is told: its channel, schedule and each part on its own", () => {
    const draft = [
      "Post these in launch week. Post 1 needs the gift set picture.",
      "",
      "### Post: instagram | day 3 | 18:30",
      "**Caption:** Gift sets are here.",
      "",
      "Made for the season.",
      "**Call to action:** Shop now — link in bio.",
      "**Hashtags:** #gifts #WinterSets, #gifts",
      "",
      "### Post: Facebook | day 4 | 09:00",
      "**Caption:**",
      "Free delivery in December.",
    ].join("\n");
    expect(splitPosts(draft)).toEqual([
      { channel: "instagram", day: 3, time: "18:30", caption: "Gift sets are here.\n\nMade for the season.", callToAction: "Shop now — link in bio.", hashtags: ["gifts", "WinterSets"] },
      { channel: "facebook", day: 4, time: "09:00", caption: "Free delivery in December.", callToAction: null, hashtags: [] },
    ]);
  });

  it("reads a post with no labels as all caption, taking the hashtags off its end", () => {
    const draft = "### Post: instagram\nGift sets are here.\nOur #1 seller is back.\n\n#gifts #winter\n#sets\n\n## Post 3 - LinkedIn\nReply to order.";
    expect(splitPosts(draft)).toEqual([
      post({ channel: "instagram", caption: "Gift sets are here.\nOur #1 seller is back.", hashtags: ["gifts", "winter", "sets"] }),
      post({ channel: "linkedin", caption: "Reply to order." }),
    ]);
  });

  it("reads the schedule from the heading: a day of the campaign and a time, and never a choice or a blank", () => {
    const posts = splitPosts(
      ["instagram | day 1 | 18:30", "facebook | Day 3 | 9:05", "tiktok | day 0 | 25:00", "tiktok | day 91", "tiktok | 07:00", "tiktok | day 2 | 6 PM", "tiktok | day 2 | 6:30am", "tiktok | day 2 | 12 AM", "tiktok | day 4 | 9 AM or 7 PM", "tiktok | day 5 | 7"]
        .map((heading) => `### Post: ${heading}\nA`)
        .join("\n"),
    );
    expect(posts.map((one) => [one.channel, one.day, one.time])).toEqual([
      ["instagram", 1, "18:30"],
      ["facebook", 3, "09:05"],
      ["tiktok", null, null],
      ["tiktok", null, null],
      ["tiktok", null, "07:00"],
      ["tiktok", 2, "18:00"],
      ["tiktok", 2, "06:30"],
      ["tiktok", 2, "00:00"],
      ["tiktok", 4, null],
      ["tiktok", 5, null],
    ]);
  });

  it("reads a post a model wrote its own way: labels fill the channel and day, and what is not published is left out", () => {
    const draft = [
      "## WEEK 1",
      "### POST 2: QUALITY STORY",
      "**Platform:** Facebook  ",
      "**Day:** 2",
      "**Time:** [INSERT OPTIMAL TIME — suggest 10 AM or 6 PM]",
      "",
      "**Caption:**",
      "This is what premium tastes like.",
      "",
      "This is crafted.",
      "",
      "**Call-to-Action:**",
      "Learn our story — link in bio.",
      "",
      "**Content:** Carousel of 3 still images.",
      "",
      "**Note:** Ask the Designer.",
      "",
      "---",
      "### Post: tiktok | day 4 | 19:00",
      "**Day:** 9",
      "**Big news:** it is here.",
      "Note: bring a friend.",
      "## NEXT STEPS FOR REVIEW",
      "Confirm the dates.",
    ].join("\n");
    expect(splitPosts(draft)).toEqual([
      { channel: "facebook", day: 2, time: null, caption: "This is what premium tastes like.\n\nThis is crafted.", callToAction: "Learn our story — link in bio.", hashtags: [] },
      // The heading wins over a label, and a line that only looks like a label stays.
      { channel: "tiktok", day: 4, time: "19:00", caption: "**Big news:** it is here.\nNote: bring a friend.", callToAction: null, hashtags: [] },
    ]);
  });

  it("keeps hashtags without their #, each once, capped", () => {
    expect(hashtagsOf("#Gifts, gifts #winter_2027 #!! #هدايا")).toEqual(["Gifts", "winter_2027", "هدايا"]);
    expect(hashtagsOf(["#a b", "c"])).toEqual(["a", "b", "c"]);
    expect(hashtagsOf(Array.from({ length: POST_HASHTAGS_MAX + 5 }, (_, i) => `t${String(i)}`))).toHaveLength(POST_HASHTAGS_MAX);
  });

  it("gives every post a day: the Social manager's, or the day after the post before it", () => {
    expect(plannedDays([post({}), post({}), post({ day: 5, time: "18:30" }), post({}), post({ day: 2 })])).toEqual([
      { day: 1, time: null },
      { day: 2, time: null },
      { day: 5, time: "18:30" },
      { day: 6, time: null },
      { day: 2, time: null },
    ]);
    expect(plannedDays([post({ day: 90 }), post({})])[1]).toEqual({ day: 90, time: null });
  });

  it("plans a post on its day of the campaign, day 1 being tomorrow on the person's clock", () => {
    // 23:30 on 14 January in UTC+2 (the browser says -120): tomorrow there is the 15th.
    const created = new Date("2027-01-14T21:30:00.000Z");
    expect(plannedInstant(created, -120, 1, "18:30").toISOString()).toBe("2027-01-15T16:30:00.000Z");
    expect(plannedInstant(created, -120, 18, null).toISOString()).toBe("2027-02-01T07:00:00.000Z");
    // The same moment is still the 14th in UTC, and already the 15th further east.
    expect(plannedInstant(created, 0, 1, "18:30").toISOString()).toBe("2027-01-15T18:30:00.000Z");
    expect(plannedInstant(created, -180, 1, "00:15").toISOString()).toBe("2027-01-15T21:15:00.000Z");
  });

  it("keeps a channel it does not know as none, and drops a post with no caption", () => {
    expect(splitPosts("### Post: WhatsApp Business\nHello\n### Post: instagram\n\n### Post: instagram\n**Hashtags:** #only\n### Post\nBye")).toEqual([post({ caption: "Hello" }), post({ caption: "Bye" })]);
  });

  it("takes a draft with no heading as one post; nothing from an empty one", () => {
    expect(splitPosts("One caption.\nTwo lines.")).toEqual([post({ caption: "One caption.\nTwo lines." })]);
    expect(splitPosts("  \n ")).toEqual([]);
  });

  it("caps how many posts and how long a caption is", () => {
    const many = Array.from({ length: POSTS_PER_DRAFT_MAX + 5 }, (_, i) => `### Post: instagram\nPost ${String(i)}`).join("\n");
    expect(splitPosts(many)).toHaveLength(POSTS_PER_DRAFT_MAX);
    expect(splitPosts(`### Post: instagram\n${"x".repeat(POST_CAPTION_MAX + 10)}`)[0]!.caption).toHaveLength(POST_CAPTION_MAX);
  });

  it("only the Social manager is told how to write posts: the shape, its own schedule, nothing to fill in", () => {
    expect(ROLES.social.instructions).toContain("### Post: <channel> | day <n> | <HH:MM>");
    expect(ROLES.social.instructions).toContain("**Caption:**");
    expect(ROLES.social.instructions).toContain("You set the schedule");
    expect(ROLES.social.instructions).toContain("Never write a weekday name, a choice of times, a bracket or a blank to fill in.");
    expect(ROLES.web.instructions).not.toContain("### Post:");
  });
});

describe("a campaign's video on its posts", () => {
  const everyChannel = () => true;

  it("goes on every post of a video-first channel, and elsewhere only on a post with no picture", () => {
    expect(VIDEO_FIRST_CHANNELS).toEqual(["instagram", "tiktok"]);
    const gets = (channel: SplitPost["channel"], hasPicture: boolean) => getsVideo({ channel, hasPicture }, everyChannel);
    expect([gets("instagram", true), gets("instagram", false), gets("tiktok", true), gets("tiktok", false)]).toEqual([true, true, true, true]);
    expect([gets("facebook", true), gets("linkedin", true)]).toEqual([false, false]);
    expect([gets("facebook", false), gets("linkedin", false)]).toEqual([true, true]);
  });

  it("never goes on a post with no channel, nor on a channel that takes no video", () => {
    expect(getsVideo({ channel: null, hasPicture: false }, everyChannel)).toBe(false);
    expect(getsVideo({ channel: "instagram", hasPicture: false }, (channel) => channel !== "instagram")).toBe(false);
    expect(getsVideo({ channel: "linkedin", hasPicture: false }, (channel) => channel !== "linkedin")).toBe(false);
  });

  const task = (id: string, role: string, waitsForId: string | null = null): ChainTask => ({ id, role, waitsForId });

  it("is the video that waits for the Designer's task of the same posts, whichever of the two came first", () => {
    // The usual plan: posts, then their pictures, then the video of those pictures.
    const after = [task("social-1", "social"), task("designer-1", "designer", "social-1"), task("video-1", "video", "designer-1")];
    expect(videoTaskFor(after, "social-1")?.id).toBe("video-1");
    // Pictures first, the posts written for them.
    const before = [task("designer-1", "designer"), task("social-1", "social", "designer-1"), task("video-1", "video", "designer-1")];
    expect(videoTaskFor(before, "social-1")?.id).toBe("video-1");
    // A video that waits for the posts themselves.
    expect(videoTaskFor([task("social-1", "social"), task("video-1", "video", "social-1")], "social-1")?.id).toBe("video-1");
  });

  it("keeps a video with its own posts when a campaign has two sets, and leaves the other set without one", () => {
    const tasks = [task("social-1", "social"), task("designer-1", "designer", "social-1"), task("social-2", "social"), task("designer-2", "designer", "social-2"), task("video-2", "video", "designer-2")];
    expect(videoTaskFor(tasks, "social-2")?.id).toBe("video-2");
    expect(videoTaskFor(tasks, "social-1")).toBeNull();
  });

  it("a video tied to no posts (made of the person's own photos) serves every post of the campaign", () => {
    const tasks = [task("social-1", "social"), task("social-2", "social"), task("video-1", "video")];
    expect(videoTaskFor(tasks, "social-1")?.id).toBe("video-1");
    expect(videoTaskFor(tasks, "social-2")?.id).toBe("video-1");
    // One that waits for a task that is neither the posts' nor their pictures' is tied to none as well.
    expect(videoTaskFor([task("web-1", "web"), task("social-1", "social"), task("video-1", "video", "web-1")], "social-1")?.id).toBe("video-1");
  });

  it("is the campaign's first video for a post whose task is gone, and none in a campaign with no video", () => {
    expect(videoTaskFor([task("social-1", "social"), task("video-1", "video", "social-1"), task("video-2", "video")], null)?.id).toBe("video-1");
    expect(videoTaskFor([task("social-1", "social"), task("designer-1", "designer", "social-1")], "social-1")).toBeNull();
  });
});
