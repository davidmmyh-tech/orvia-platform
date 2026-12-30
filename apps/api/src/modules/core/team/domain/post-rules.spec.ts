import { type ChainTask, getsVideo, hashtagsOf, plannedInstants, POST_CAPTION_MAX, POST_HASHTAGS_MAX, POSTS_PER_DRAFT_MAX, postsZone, SCHEDULE_DATE_DAYS_MAX, splitPosts, type SplitPost, VIDEO_FIRST_CHANNELS, videoTaskFor, missingPosts, morePostsNote, postsTokens } from "./post-rules";
import { ROLES } from "./roles";

const post = (over: Partial<SplitPost>): SplitPost => ({ channel: null, caption: "x", callToAction: null, hashtags: [], day: null, date: null, now: false, time: null, ...over });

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
      post({ channel: "instagram", day: 3, time: "18:30", caption: "Gift sets are here.\n\nMade for the season.", callToAction: "Shop now — link in bio.", hashtags: ["gifts", "WinterSets"] }),
      post({ channel: "facebook", day: 4, time: "09:00", caption: "Free delivery in December." }),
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

  it("reads a date the person named, and a post that goes out at once; a date that is none of the calendar's is no date", () => {
    const posts = splitPosts(["instagram | 2027-01-14 | 18:30", "facebook | 2027-02-30 | 18:30", "tiktok | now", "tiktok | Right now | 18:30", "tiktok | 14-01-2027 | 6 PM"].map((heading) => `### Post: ${heading}\nA`).join("\n"));
    expect(posts.map(({ day, date, now, time }) => [day, date, now, time])).toEqual([
      [null, "2027-01-14", false, "18:30"],
      [null, null, false, "18:30"],
      [null, null, true, null],
      // It has no hour of its own: it goes out when it is approved.
      [null, null, true, null],
      [null, null, false, "18:00"],
    ]);
    // Written as a line of its own, unless the heading said when.
    expect(splitPosts("### Post: instagram\n**Date:** 2027-01-14\n**Time:** 6 PM\n**Caption:** A")[0]).toEqual(post({ channel: "instagram", caption: "A", date: "2027-01-14", time: "18:00" }));
    expect(splitPosts("### Post: instagram | day 2\n**Date:** 2027-01-14\n**Caption:** A")[0]).toMatchObject({ day: 2, date: null });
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
      post({ channel: "facebook", day: 2, caption: "This is what premium tastes like.\n\nThis is crafted.", callToAction: "Learn our story — link in bio." }),
      // The heading wins over a label, and a line that only looks like a label stays.
      post({ channel: "tiktok", day: 4, time: "19:00", caption: "**Big news:** it is here.\nNote: bring a friend." }),
    ]);
  });

  it("keeps hashtags without their #, each once, capped", () => {
    expect(hashtagsOf("#Gifts, gifts #winter_2027 #!! #هدايا")).toEqual(["Gifts", "winter_2027", "هدايا"]);
    expect(hashtagsOf(["#a b", "c"])).toEqual(["a", "b", "c"]);
    expect(hashtagsOf(Array.from({ length: POST_HASHTAGS_MAX + 5 }, (_, i) => `t${String(i)}`))).toHaveLength(POST_HASHTAGS_MAX);
  });

  describe("when a post goes out", () => {
    // Half past one in the afternoon of Thursday 14 January in Cairo.
    const approved = new Date("2027-01-14T11:30:00.000Z");
    const CAIRO = "Africa/Cairo";
    const planned = (posts: Partial<SplitPost>[], at = approved, zone = CAIRO) => plannedInstants(posts.map(post), at, zone).map((each) => each.toISOString());

    it("gives every post a day: the Social manager's, or the day after the post before it", () => {
      expect(planned([{}, {}, { day: 5, time: "18:30" }, {}, { day: 2 }])).toEqual(["2027-01-15T07:00:00.000Z", "2027-01-16T07:00:00.000Z", "2027-01-19T16:30:00.000Z", "2027-01-20T07:00:00.000Z", "2027-01-16T07:00:00.000Z"]);
      // Never past the last day a campaign is planned for. Egypt is on its summer clock by then.
      const [last, after] = planned([{ day: 90 }, {}]);
      expect([last, after]).toEqual(["2027-04-14T07:00:00.000Z", "2027-04-14T07:00:00.000Z"]);
    });

    it("puts it on the date the person named, today's included, and at once when they asked for that", () => {
      expect(planned([{ date: "2027-01-21", time: "18:30" }, {}, { date: "2027-01-14", time: "18:30" }, { now: true }, {}])).toEqual(["2027-01-21T16:30:00.000Z", "2027-01-22T07:00:00.000Z", "2027-01-14T16:30:00.000Z", approved.toISOString(), "2027-01-15T07:00:00.000Z"]);
    });

    it("for today with no hour, takes the usual one while it is still to come, else goes out at once", () => {
      expect(planned([{ date: "2027-01-14" }])).toEqual([approved.toISOString()]);
      expect(planned([{ date: "2027-01-14" }], new Date("2027-01-14T05:00:00.000Z"))).toEqual(["2027-01-14T07:00:00.000Z"]);
    });

    it("leaves a date that has passed where it was given, and reads one more than a year away as a slip", () => {
      expect(planned([{ date: "2027-01-12", time: "18:30" }])).toEqual(["2027-01-12T16:30:00.000Z"]);
      expect(planned([{ date: "2072-01-14", time: "18:30" }])).toEqual(["2027-01-15T16:30:00.000Z"]);
      expect(SCHEDULE_DATE_DAYS_MAX).toBeGreaterThan(365);
    });

    it("counts days on the clock it is given: day 1 is tomorrow there", () => {
      // 23:30 on the 14th in Cairo, still the 14th in UTC, and already the 15th in Dubai.
      const late = new Date("2027-01-14T21:30:00.000Z");
      expect(planned([{ day: 1, time: "18:30" }], late)).toEqual(["2027-01-15T16:30:00.000Z"]);
      expect(planned([{ day: 1, time: "18:30" }], late, "+00:00")).toEqual(["2027-01-15T18:30:00.000Z"]);
      expect(planned([{ day: 1, time: "00:15" }], late, "+04:00")).toEqual(["2027-01-15T20:15:00.000Z"]);
    });

    it("keeps the hour when Egypt's clocks change between the approval and the post", () => {
      expect(planned([{ date: "2027-04-20", time: "18:30" }, { date: "2027-05-02", time: "18:30" }], new Date("2027-04-10T09:00:00.000Z"))).toEqual(["2027-04-20T16:30:00.000Z", "2027-05-02T15:30:00.000Z"]);
    });
  });

  it("plans on Egypt's clock, unless the person approving is on another", () => {
    const winter = new Date("2027-01-14T11:30:00.000Z");
    const summer = new Date("2027-07-14T11:30:00.000Z");
    // Nobody's clock is known (the worker), or the person's shows Egypt's time.
    expect([postsZone(winter), postsZone(winter, -120), postsZone(summer, -180)]).toEqual(["Africa/Cairo", "Africa/Cairo", "Africa/Cairo"]);
    expect([postsZone(winter, -240), postsZone(summer, -120), postsZone(winter, 0), postsZone(winter, 300)]).toEqual(["+04:00", "+02:00", "+00:00", "-05:00"]);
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
    expect(ROLES.social.instructions).toContain("### Post: <channel> | <day> | <HH:MM>");
    expect(ROLES.social.instructions).toContain("written YYYY-MM-DD and counted from today");
    expect(ROLES.social.instructions).toContain("it is the word now, with no time after it");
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

describe("how many posts a draft holds, against how many were decided", () => {
  const draft = (count: number) => Array.from({ length: count }, (_, index) => `### Post: instagram | day ${String(index + 1)} | 18:30\n**Caption:** Post ${String(index + 1)}`).join("\n\n");
  it("counts what is missing, and a set with no post headings is one post", () => {
    expect([missingPosts(draft(8), 8), missingPosts(draft(9), 8), missingPosts(draft(1), 8), missingPosts(draft(1), null)]).toEqual([0, 0, 7, 0]);
    expect(missingPosts("**Monday**\nA post\n\n**Tuesday**\nAnother", 2)).toBe(1);
    expect(morePostsNote(8, 7)).toContain("holds 1 of the 8 posts");
  });
  it("gives a long set room to be written whole", () => {
    expect([postsTokens(4_000, null), postsTokens(4_000, 8), postsTokens(4_000, 20)]).toEqual([4_000, 4_000, 10_000]);
  });
});
