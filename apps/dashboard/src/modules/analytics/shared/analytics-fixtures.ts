import type { AnalyticsPost, Audience, CampaignDetail, Campaigns, Channel, Comments, Overview, Patterns, PostDetail, PostsPage, Range, Tile, TileMetric } from "./analytics.service";

/** Answers of the analytics routes for the page tests, typed on the generated client so a changed shape fails here first. Nothing in them is real. */

export const range: Range = { from: "2026-12-01", to: "2026-12-07", previousFrom: "2026-11-24", previousTo: "2026-11-30", days: 7 };

const numbers = { reach: 1200, impressions: 3400, views: null, likes: 80, comments: 12, shares: 6, saves: 4, clicks: 9, engagements: 102, engagementRate: 0.085, rateBase: "reach" as const };

const VALUES: Record<TileMetric, number | null> = { followers: 5200, reach: 1200, impressions: 3400, views: null, engagements: 102, engagementRate: 0.085, likes: 80, comments: 12, shares: 6, saves: 4, clicks: 9, posts: 3 };
export const tiles = (over: Partial<Record<TileMetric, Partial<Tile>>> = {}): Tile[] =>
  (Object.keys(VALUES) as TileMetric[]).map((metric) => ({ metric, value: VALUES[metric], previous: null, difference: null, change: null, leftOut: [], ...over[metric] }));

export const post = (over: Partial<AnalyticsPost> = {}): AnalyticsPost => ({
  id: "cp1",
  channel: "instagram",
  kind: "picture",
  publishedAt: "2026-12-03T10:00:00.000Z",
  text: "Canvas totes are back in stock",
  url: "https://social.example.test/p/1",
  fileId: "f1",
  postId: "p1",
  campaignId: "c1",
  campaignTitle: "Winter launch",
  ...numbers,
  averageWatchSeconds: null,
  completionRate: null,
  readAt: "2026-12-07T08:00:00.000Z",
  ...over,
});

const channel = (name: Channel, over: Partial<Overview["channels"][number]> = {}): Overview["channels"][number] => ({ channel: name, state: "connected", historyState: "ready", numbersReadAt: "2026-12-07T08:00:00.000Z", tiles: tiles(), ...over });

export const overview = (over: Partial<Overview> = {}): Overview => ({
  range,
  channels: [channel("instagram"), channel("linkedin")],
  tiles: tiles({ reach: { previous: 1000, difference: 200, change: 0.2 }, impressions: { leftOut: ["linkedin"] } }),
  days: [
    { day: "2026-12-06", ...numbers, followers: 5150, posts: 1 },
    { day: "2026-12-07", ...numbers, reach: 700, followers: 5200, posts: 2 },
  ],
  followers: [
    { channel: "instagram", points: [{ day: "2026-12-06", followers: 4100 }, { day: "2026-12-07", followers: 4130 }] },
    { channel: "linkedin", points: [{ day: "2026-12-07", followers: 1070 }] },
  ],
  readings: [],
  bestPosts: [post()],
  refreshAt: null,
  ...over,
});
export const oneChannel = (over: Partial<Overview["channels"][number]>) => overview({ channels: [channel("instagram", over)] });

export const patterns = (over: Partial<Patterns> = {}): Patterns => ({
  range,
  posts: 12,
  timesMinPosts: 10,
  times: [
    { weekday: 1, hour: 9, posts: 4, engagementRate: 0.12 },
    { weekday: 3, hour: 18, posts: 2, engagementRate: 0.04 },
  ],
  kinds: [
    { kind: "picture", posts: 9, averageReach: 900, engagementRate: 0.07 },
    { kind: "video", posts: 3, averageReach: null, engagementRate: null },
  ],
  ...over,
});

export const postsPage = (items: AnalyticsPost[], nextCursor: string | null = null, total = items.length): PostsPage => ({ items, nextCursor, range, total });

export const postDetail = (over: Partial<PostDetail> = {}): PostDetail => ({
  post: post(),
  days: [
    { day: "2026-12-03", ...numbers, reach: 400 },
    { day: "2026-12-04", ...numbers },
  ],
  usual: { posts: 8, reach: 1000, engagements: 120, engagementRate: 0.085, reachChange: 0.2, engagementsChange: -0.15, engagementRateChange: 0 },
  ...over,
});

export const comments = (over: Partial<Comments> = {}): Comments => ({
  state: "given",
  items: [
    {
      id: "k1",
      author: "sample-reader-1",
      fromOwner: false,
      text: "Do you ship outside the city?",
      at: "2026-12-03T12:00:00.000Z",
      likes: 3,
      replyCount: 2,
      replies: [{ id: "k2", author: "sample-shop", fromOwner: true, text: "We do, everywhere.", at: "2026-12-03T12:30:00.000Z", likes: null }],
    },
  ],
  nextCursor: null,
  ...over,
});

export const audience = (over: Partial<Audience> = {}): Audience => ({
  channel: "instagram",
  state: "given",
  readOn: "2026-12-05",
  kinds: [
    { kind: "gender", segments: [{ segment: "female", share: 0.62 }, { segment: "male", share: 0.35 }] },
    { kind: "country", segments: [{ segment: "EG", share: 0.7 }] },
    { kind: "age", segments: [{ segment: "25-34", share: 0.44 }] },
  ],
  ...over,
});

const campaign = { campaignId: "c1", title: "Winter launch", postsPlanned: 6, postsPublished: 2, ...numbers };
export const campaigns = (list: Campaigns["campaigns"] = [campaign]): Campaigns => ({ range, campaigns: list });
export const campaignDetail = (over: Partial<CampaignDetail> = {}): CampaignDetail => ({
  campaign,
  channels: [{ channel: "instagram", posts: 2, ...numbers }],
  days: [{ day: "2026-12-03", ...numbers }, { day: "2026-12-04", ...numbers }],
  posts: [post(), post({ id: "cp2", text: "Behind the stitching", engagementRate: 0.03 })],
  ...over,
});
