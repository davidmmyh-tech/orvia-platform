import { INSTAGRAM_HASHTAGS_MAX, kindsOf, MIX_SHAPE, mixNote, mixOf, POST_CRAFT, POST_KIND_IDS, POST_KINDS, POST_MIX_IDS } from "./post-kinds";
import { POSTS_NOTE, POSTS_PER_DRAFT_MAX, splitPosts } from "./post-rules";
import { BRIEF_LINES, briefNote, briefWritten, readBrief } from "./task-brief-rules";

/** docs/features/posts-and-calendar.md, How posts are written */
describe("a campaign's mix of posts", () => {
  it("is one of ours, and none for anything else", () => {
    expect(mixOf(" Sale ")).toBe("sale");
    for (const none of ["", "viral", "constructor", null, undefined, 1]) expect(mixOf(none)).toBeNull();
  });

  it.each(POST_MIX_IDS)("%s gives every post a kind, for any number of them, and never the same twice in a row", (mix) => {
    for (let count = 1; count <= POSTS_PER_DRAFT_MAX; count += 1) {
      const kinds = kindsOf(mix, count);
      expect(kinds).toHaveLength(count);
      expect(kinds.every((kind) => POST_KIND_IDS.includes(kind))).toBe(true);
      expect(kinds.filter((kind, index) => index > 0 && kind === kinds[index - 1])).toEqual([]);
      // However long it is, selling posts are never most of it.
      if (count >= 5) expect(kinds.filter((kind) => kind === "offer" || kind === "last").length).toBeLessThanOrEqual(Math.floor(count / 2));
    }
  });

  it("keeps what matters most when posts are few, each in its place", () => {
    expect(kindsOf("sale", 3)).toEqual(["offer", "show", "last"]);
    expect(kindsOf("launch", 4)).toEqual(["tease", "new", "show", "scene"]);
    expect(kindsOf("season", 8).at(-1)).toBe("last");
    expect(kindsOf("launch", 1)).toEqual(["new"]);
  });

  it("is told to the Team chat, kept beside the number of posts and nowhere else, and told to the Social manager post by post", () => {
    expect(BRIEF_LINES).toContain(MIX_SHAPE);
    const brief = readBrief("social", { posts: 3, mix: "sale" }, { files: null });
    expect(brief).toEqual({ posts: 3, mix: "sale" });
    expect(readBrief("social", { posts: 3, mix: "viral" }, { files: null })).toEqual({ posts: 3 });
    expect(readBrief("social", { mix: "sale" }, { files: null })).toBeNull();
    // Written beside "what", as models sometimes do.
    expect(briefWritten("social", { role: "social", posts: 3, mix: "sale" })).toEqual({ posts: 3, mix: "sale" });
    const told = briefNote("social", brief)!;
    expect(told).toContain("Write exactly 3 posts");
    expect(told).toContain("Post 1: offer\nPost 2: show\nPost 3: last");
    expect(told).toContain(POST_KINDS.last.does);
    expect(told).not.toContain(POST_KINDS.tip.does);
    expect(briefNote("social", { posts: 3 })).not.toContain("[What each post is]");
    // A kind is never a reason to make something up.
    expect(mixNote("sale", 3)).toContain("is not made up");
  });

  it("an Instagram post keeps the hashtags Instagram takes, the first ones, also under a caption with no label", () => {
    const draft = (channel: string) => `### Post: ${channel} | Day 1 | 18:00\nA new mug.\nHashtags: #a #b #c #d #e #f #g`;
    expect(splitPosts(draft("instagram"))[0]!.hashtags).toEqual(["a", "b", "c", "d", "e"]);
    expect(splitPosts(draft("instagram"))[0]!.caption).toBe("A new mug.");
    expect(splitPosts(draft("facebook"))[0]!.hashtags).toHaveLength(7);
    expect(POST_CRAFT).toContain(`3 to ${String(INSTAGRAM_HASHTAGS_MAX)} hashtags`);
  });

  it("every post is told how to be written, whatever its mix", () => {
    expect(POSTS_NOTE).toContain(POST_CRAFT);
    for (const channel of ["instagram:", "facebook:", "tiktok:", "linkedin:"]) expect(POST_CRAFT).toContain(channel);
    expect(POST_CRAFT).toContain("No invented customer, review, number of buyers, shortage or deadline.");
  });
});
