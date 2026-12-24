import { type AccountFacts, blockerFor, CHANNEL_RULES, hasBlank, type PostFacts, postText, reasonForFailure, takesStoreLink } from "./channel-rules";

const connected: AccountFacts = { state: "connected", tiktokAudience: null };
const square = { width: 1024, height: 1024 };
const post = (change: Partial<PostFacts> = {}): PostFacts => ({ channel: "facebook", text: "Gift sets are back", picture: null, ...change });

describe("postText", () => {
  it("is the caption, then the call to action, then the hashtags with their #", () => {
    expect(postText({ caption: " Gift sets are back ", callToAction: "Shop now", hashtags: ["gifts", "winter"] })).toBe("Gift sets are back\n\nShop now\n\n#gifts #winter");
  });

  it("leaves out the parts a post does not have", () => {
    expect(postText({ caption: "Gift sets are back", callToAction: null, hashtags: [] })).toBe("Gift sets are back");
    expect(postText({ caption: "Gift sets are back", callToAction: " ", hashtags: ["gifts"] })).toBe("Gift sets are back\n\n#gifts");
  });

  it("carries the store's tracked link before the hashtags, or in place of the store's address the text has", () => {
    const store = { address: "https://test-store-1.stores.test", code: "abcdefgh23" };
    expect(postText({ caption: "Gift sets are back", callToAction: "Shop now", hashtags: ["gifts"] }, store)).toBe("Gift sets are back\n\nShop now\n\nhttps://test-store-1.stores.test/?via=abcdefgh23\n\n#gifts");
    expect(postText({ caption: "Gift sets are back", callToAction: "Shop at test-store-1.stores.test", hashtags: ["gifts"] }, store)).toBe("Gift sets are back\n\nShop at https://test-store-1.stores.test/?via=abcdefgh23\n\n#gifts");
  });

  it("goes only where a link in a post can be opened", () => {
    expect(["facebook", "linkedin", "instagram", "tiktok", null].map((channel) => takesStoreLink(channel as never))).toEqual([true, true, false, false, false]);
  });
});

describe("blockerFor", () => {
  it("nothing stands in the way of a text post on a channel that takes one", () => {
    expect(blockerFor(post(), connected)).toBeNull();
    expect(blockerFor(post({ channel: "linkedin" }), connected)).toBeNull();
  });

  it("names the first thing in the way: the channel, then the account, then the content", () => {
    expect(blockerFor(post({ channel: null }), connected)).toBe("no_channel");
    expect(blockerFor(post({ channel: "instagram" }), null)).toBe("no_account");
    expect(blockerFor(post({ channel: "instagram" }), { ...connected, state: "reconnect_needed" })).toBe("reconnect_needed");
    expect(blockerFor(post({ channel: "instagram" }), connected)).toBe("picture_needed");
  });

  it("a post with a blank left to fill in does not go out", () => {
    expect(blockerFor(post({ text: "Shop now [link to online store]" }), connected)).toBe("fill_in_needed");
    expect(hasBlank("Available [at online store/physical shop/marketplaces]")).toBe(true);
    expect(hasBlank("Gift sets are back :] and [x]")).toBe(false);
    expect(hasBlank("Free delivery (Cairo only)")).toBe(false);
  });

  it("TikTok waits for the person's choices, then needs a picture", () => {
    expect(blockerFor(post({ channel: "tiktok", picture: square }), connected)).toBe("choices_needed");
    expect(blockerFor(post({ channel: "tiktok" }), { ...connected, tiktokAudience: "SELF_ONLY" })).toBe("picture_needed");
    expect(blockerFor(post({ channel: "tiktok", picture: { width: 576, height: 1024 } }), { ...connected, tiktokAudience: "SELF_ONLY" })).toBeNull();
  });

  it("counts the text in characters against the channel's limit", () => {
    for (const channel of ["facebook", "instagram", "tiktok", "linkedin"] as const) {
      const max = CHANNEL_RULES[channel].textMax;
      const account = { ...connected, tiktokAudience: "SELF_ONLY" };
      expect(blockerFor(post({ channel, text: "x".repeat(max), picture: square }), account)).toBeNull();
      expect(blockerFor(post({ channel, text: "x".repeat(max + 1), picture: square }), account)).toBe("text_too_long");
    }
    // An emoji is one character, as the channels count it.
    expect(blockerFor(post({ channel: "instagram", text: "🎁".repeat(2200), picture: square }), connected)).toBeNull();
  });

  it("Instagram takes 4:5 to 1.91:1: the Designer's square, portrait and wide, never tall", () => {
    const shape = (width: number, height: number) => blockerFor(post({ channel: "instagram", picture: { width, height } }), connected);
    expect(shape(1024, 1024)).toBeNull();
    expect(shape(832, 1024)).toBeNull();
    expect(shape(1080, 1350)).toBeNull();
    expect(shape(1024, 576)).toBeNull();
    expect(shape(576, 1024)).toBe("picture_shape");
    expect(shape(2000, 1000)).toBe("picture_shape");
  });

  it("LinkedIn takes no picture under 552 × 276; a picture whose size is unknown is let through", () => {
    expect(blockerFor(post({ channel: "linkedin", picture: { width: 551, height: 400 } }), connected)).toBe("picture_shape");
    expect(blockerFor(post({ channel: "linkedin", picture: { width: 576, height: 1024 } }), connected)).toBeNull();
    expect(blockerFor(post({ channel: "linkedin", picture: { width: null, height: null } }), connected)).toBeNull();
  });
});

describe("reasonForFailure", () => {
  it("turns what the provider said into the post's reason", () => {
    expect(reasonForFailure("reconnect_needed")).toBe("reconnect_needed");
    expect(reasonForFailure("channel_limit")).toBe("channel_limit");
    expect(reasonForFailure("channel_down")).toBe("service_down");
    expect(reasonForFailure("content_refused")).toBe("channel_refused");
    expect(reasonForFailure("unknown")).toBe("channel_refused");
    expect(reasonForFailure(null)).toBe("channel_refused");
  });
});
