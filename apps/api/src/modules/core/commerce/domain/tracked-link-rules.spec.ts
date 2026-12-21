import { linkCodeOf, linkKeyOf } from "./tracked-link-rules";

describe("tracked links", () => {
  it("draws a code of ten letters and digits", () => {
    expect(linkCodeOf(Uint8Array.from([0, 25, 26, 31, 32, 255, 1, 2, 3, 4, 99]))).toBe("az27a7bcde");
  });

  it("knows a link by its channel, campaign and post", () => {
    expect(linkKeyOf({ channel: "instagram", campaignId: null, postId: null })).toBe("instagram:-:-");
    expect(linkKeyOf({ channel: "facebook", campaignId: "c1", postId: "p1" })).toBe("facebook:c1:p1");
  });
});
