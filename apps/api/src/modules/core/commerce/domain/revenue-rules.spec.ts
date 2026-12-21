import { addSums, groupRevenue, NO_SUMS, numbersOf, returnOf, type RevenuePart, type Sums } from "./revenue-rules";

const part = (more: Partial<RevenuePart>): RevenuePart => ({ ...NO_SUMS, origin: "link", campaignId: null, campaignTitle: null, channel: null, postId: null, ...more });
const winter = { campaignId: "c1", campaignTitle: "Winter" };

describe("the revenue report", () => {
  const parts = [
    part({ ...winter, channel: "facebook", postId: "p1", orders: 2, sold: 2, received: 300, visits: 10 }),
    part({ ...winter, channel: "facebook", orders: 1, sold: 1, received: 100, visits: 5 }),
    part({ ...winter, channel: "instagram", orders: 1, sold: 1, received: 900, visits: 20 }),
    part({ ...winter, origin: "typed", channel: "facebook", orders: 1, sold: 1, received: 5000 }),
    part({ channel: "tiktok", orders: 1, sold: 1, received: 50 }),
    part({ origin: "direct", orders: 4, sold: 3, received: 700, visits: 40 }),
    part({ campaignTitle: "Old one", channel: "tiktok", orders: 1, sold: 1, received: 10 }),
  ];
  const { campaigns, others } = groupRevenue(parts);

  it("puts each channel under its campaign, a typed sale on a line of its own and out of what was measured", () => {
    expect(campaigns.map((group) => [group.campaignTitle, group.campaignId, group.measured.received])).toEqual([["Winter", "c1", 1300], ["Old one", null, 10]]);
    expect(campaigns[0]!.lines.map((line) => [line.origin, line.channel, line.sums.received])).toEqual([["typed", "facebook", 5000], ["link", "instagram", 900], ["link", "facebook", 400]]);
  });

  it("splits a channel by post, and says when the post is not known", () => {
    expect(campaigns[0]!.lines[2]!.posts.map((post) => [post.postId, post.sums.received])).toEqual([["p1", 300], [null, 100]]);
    expect(campaigns[0]!.lines[0]!.posts).toEqual([]);
  });

  it("adds up to everything that went in", () => {
    const all = [...campaigns.flatMap((group) => group.lines), ...others].map((line) => line.sums).reduce<Sums>(addSums, NO_SUMS);
    expect(all).toEqual(parts.reduce<Sums>(addSums, NO_SUMS));
  });

  it("lists a campaign with a cost once, also when nothing came of it", () => {
    const listed = groupRevenue(parts, [{ campaignId: "c1", campaignTitle: "Winter" }, { campaignId: "c2", campaignTitle: "Quiet" }]).campaigns;
    expect(listed.map((group) => [group.campaignTitle, group.lines.length])).toEqual([["Winter", 3], ["Old one", 1], ["Quiet", 0]]);
  });

  it("works out averages and shares only where there is something to divide by", () => {
    expect(numbersOf({ ...NO_SUMS, orders: 4, sold: 3, received: 700, visits: 40, refused: 1, handedOver: 3 })).toMatchObject({ averageOrder: 233, conversion: 0.1, refusedShare: 0.25 });
    expect(numbersOf(NO_SUMS)).toMatchObject({ averageOrder: null, conversion: null, refusedShare: null, visits: 0 });
    expect(numbersOf({ ...NO_SUMS, orders: 1 }, false)).toMatchObject({ visits: null, conversion: null });
  });

  it("gives a return only where a cost was typed", () => {
    expect(returnOf(1300, 500)).toBe(2.6);
    expect(returnOf(0, 500)).toBe(0);
    for (const cost of [null, 0]) expect(returnOf(1300, cost)).toBeNull();
  });
});
