import { createHash, randomUUID } from "node:crypto";
import { deflateSync } from "node:zlib";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { simulatedWait } from "../../simulations";
import {
  SOCIAL_AUDIENCE_KINDS,
  SOCIAL_CHANNELS,
  SOCIAL_METRICS,
  type SocialAccount,
  type SocialAccountDay,
  type SocialAccountOptions,
  type SocialAudienceKind,
  type SocialAudienceSegment,
  type SocialChannel,
  type SocialChannelPost,
  type SocialComment,
  type SocialConnection,
  type SocialDay,
  SocialErrorCode,
  type SocialMetric,
  type SocialMetrics,
  SocialOperation,
  type SocialOption,
  type SocialPost,
  type SocialPostKind,
  type SocialPostRequest,
  type SocialProvider,
  type SocialWebhookEvent,
  type SocialWebhookRequest,
} from "../social.port";
import { parseSocialWebhookBody, signStandardWebhook, verifyStandardWebhook } from "./standard-webhook";

/** What the simulator's own webhooks say. */
export type SimulatedSocialWebhookBody = { type: "post"; postRef: string } | { type: "account_disconnected"; accountRef: string } | { type: "numbers_changed"; accountRef: string } | { type: "other" };

/**
 * Words in a post's text that make the simulator answer a certain way, so every outcome can be
 * seen locally and tested. A text with none is published.
 */
export const SIMULATED_SOCIAL_MARKERS = {
  /** The provider is down. */
  down: "{sim:down}",
  /** The same content already went out. */
  duplicate: "{sim:duplicate}",
  /** The account must be connected again. */
  reconnect: "{sim:reconnect}",
  /** The channel refuses the content. */
  refuse: "{sim:refuse}",
  /** Still publishing when the call answers; published when read later. */
  slow: "{sim:slow}",
  /** The channel does not take the post's video. A post with no video is not touched by it. */
  noVideo: "{sim:no-video}",
} as const;

/** The places the simulated sign-in of each channel can connect. None: the account connects at once. */
const CHOICES: Record<SocialChannel, SocialOption[]> = {
  instagram: [],
  tiktok: [],
  facebook: [
    { id: "page-1", name: "Simulated Page One", kind: "page" },
    { id: "page-2", name: "Simulated Page Two", kind: "page" },
  ],
  linkedin: [
    { id: "member", name: "Simulated Member", kind: "profile" },
    { id: "company", name: "Simulated Company", kind: "organization" },
  ],
};

const TIKTOK_AUDIENCES = ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "SELF_ONLY"];
const NEEDS_PICTURE: readonly SocialChannel[] = ["instagram", "tiktok"];
/** The longest video the simulated TikTok account may post, as the real one says for each account. */
export const SIMULATED_TIKTOK_VIDEO_SECONDS = 600;

/** The numbers each simulated channel does not give, as the real ones leave some out (social-analytics.md, What is counted). */
const NOT_GIVEN: Record<SocialChannel, readonly SocialMetric[]> = { instagram: ["clicks"], facebook: ["saves"], tiktok: ["impressions", "reach", "clicks"], linkedin: ["saves"] };
/** The kinds of post seen on each simulated channel. */
const KINDS: Record<SocialChannel, readonly SocialPostKind[]> = { instagram: ["picture", "video", "carousel"], facebook: ["picture", "video", "text"], tiktok: ["video", "picture"], linkedin: ["text", "picture", "carousel"] };
/** A simulated audience, largest segments only, as a channel names them. */
const AUDIENCE: Record<SocialAudienceKind, ReadonlyArray<[string, number]>> = {
  age: [["18-24", 0.22], ["25-34", 0.38], ["35-44", 0.2], ["45-54", 0.12], ["55+", 0.06]],
  gender: [["female", 0.55], ["male", 0.42]],
  country: [["EG", 0.58], ["SA", 0.19], ["AE", 0.11]],
  city: [["Cairo", 0.34], ["Alexandria", 0.12], ["Riyadh", 0.09]],
};
const DAY_MS = 86_400_000;
const POSTS_PAGE = 20;
const COMMENTS_PAGE = 5;

const isChannel = (value: string | undefined): value is SocialChannel => (SOCIAL_CHANNELS as readonly string[]).includes(value ?? "");
const notFound = () => new ProviderRejected(SocialErrorCode.notFound);

type Outcome = "ok" | "slow" | "refused";

/**
 * Pretend social provider for local work and tests: connects nothing and posts nowhere. It keeps
 * no state: every ref says what it stands for, so the API and the worker, two programs, agree
 * without sharing memory. The simulated sign-in sends the person straight back, already signed in.
 * `published` lists what this process was asked to post, for tests.
 */
export class SimulatedSocialProvider implements SocialProvider {
  readonly name = "simulated";
  /** `videoBytes`: how many bytes of the post's video were read from its stream; null for a post with none. */
  readonly published: Array<SocialPostRequest & { ref: string; videoBytes: number | null }> = [];

  constructor(private readonly options: { log: ProviderLog; webhookSecret?: string; callDelayMs?: number; now?: () => number; nextId?: () => string }) {}

  group(key: string): Promise<{ groupRef: string }> {
    return this.call(SocialOperation.group, () => ({ groupRef: `sim_grp_${key}` }));
  }

  connect(request: { groupRef: string; channel: SocialChannel; returnUrl: string }): Promise<SocialConnection> {
    return this.call(SocialOperation.connect, () => {
      const ref = `sim_con_${request.channel}_${(this.options.nextId ?? randomUUID)().replaceAll("_", "-")}`;
      // The simulated sign-in: straight back to us, as a provider returns the person, with the connection named.
      const back = new URL(request.returnUrl);
      back.searchParams.set("connectionId", ref);
      return { ref, state: "awaiting_sign_in" as const, signInUrl: back.toString(), options: [], accountRef: null };
    });
  }

  connection(connectionRef: string): Promise<SocialConnection> {
    return this.call(SocialOperation.connection, () => {
      const { channel, id } = connectionOf(connectionRef);
      const options = CHOICES[channel];
      if (options.length > 0) return { ref: connectionRef, state: "awaiting_choice" as const, signInUrl: null, options, accountRef: null };
      return { ref: connectionRef, state: "connected" as const, signInUrl: null, options: [], accountRef: `sim_acc_${channel}_${id}_only` };
    });
  }

  choose(connectionRef: string, optionId: string): Promise<SocialConnection> {
    return this.call(SocialOperation.choose, () => {
      const { channel, id } = connectionOf(connectionRef);
      if (!CHOICES[channel].some((option) => option.id === optionId)) throw new ProviderRejected(ProviderErrorCode.invalidRequest);
      return { ref: connectionRef, state: "connected" as const, signInUrl: null, options: [], accountRef: `sim_acc_${channel}_${id}_${optionId}` };
    });
  }

  account(accountRef: string): Promise<SocialAccount> {
    return this.call(SocialOperation.account, () => {
      const { channel, optionId } = accountOf(accountRef);
      const option = CHOICES[channel].find((entry) => entry.id === optionId);
      return { ref: accountRef, channel, handle: `simulated_${channel}`, name: option?.name ?? "Simulated account", state: "connected" as const };
    });
  }

  disconnect(): Promise<void> {
    return this.call(SocialOperation.disconnect, () => undefined);
  }

  accountOptions(accountRef: string, channel: SocialChannel): Promise<SocialAccountOptions> {
    return this.call(SocialOperation.options, () => {
      accountOf(accountRef);
      return { audiences: channel === "tiktok" ? [...TIKTOK_AUDIENCES] : [] };
    });
  }

  /**
   * A post with a video is a video post: its video is read to the end, as an upload would, and a
   * channel that needs a picture takes the video in its place. A video is refused when the text
   * says so, when what was read is not the size it was said to be, and on TikTok when it is longer
   * than the account may post or its audience is not one the account offers.
   */
  publish(request: SocialPostRequest): Promise<SocialPost> {
    return this.call(SocialOperation.publish, async () => {
      accountOf(request.accountRef);
      const has = (marker: string) => request.text.includes(marker);
      if (has(SIMULATED_SOCIAL_MARKERS.down)) throw new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}503`);
      if (has(SIMULATED_SOCIAL_MARKERS.duplicate)) throw new ProviderRejected(SocialErrorCode.duplicate);
      if (has(SIMULATED_SOCIAL_MARKERS.reconnect)) throw new ProviderRejected(SocialErrorCode.reconnectNeeded);
      const { video } = request;
      if (!request.picture && !video && NEEDS_PICTURE.includes(request.channel)) throw new ProviderRejected(ProviderErrorCode.invalidRequest);
      let videoBytes: number | null = null;
      if (video) {
        const tiktokRefuses = request.channel === "tiktok" && (video.durationMs > SIMULATED_TIKTOK_VIDEO_SECONDS * 1000 || (request.tiktok !== undefined && !TIKTOK_AUDIENCES.includes(request.tiktok.audience)));
        if (has(SIMULATED_SOCIAL_MARKERS.noVideo) || tiktokRefuses) throw new ProviderRejected(SocialErrorCode.videoRefused);
        videoBytes = 0;
        for await (const chunk of await video.open()) videoBytes += (chunk as Buffer).length;
        if (videoBytes !== video.sizeBytes) throw new ProviderRejected(SocialErrorCode.videoRefused);
      }

      const outcome: Outcome = has(SIMULATED_SOCIAL_MARKERS.refuse) ? "refused" : has(SIMULATED_SOCIAL_MARKERS.slow) ? "slow" : "ok";
      const key = createHash("sha256").update(request.idempotencyKey).digest("hex").slice(0, 16);
      const ref = `sim_post_${outcome}_${request.channel}_${key}_${Buffer.from(request.reference).toString("hex")}`;
      if (!this.published.some((sent) => sent.ref === ref)) this.published.push({ ...request, ref, videoBytes });
      const post = postOf(ref);
      return outcome === "slow" ? { ...post, state: "publishing" as const, url: null } : post;
    });
  }

  post(postRef: string): Promise<SocialPost> {
    return this.call(SocialOperation.post, () => postOf(postRef));
  }

  importPosts(accountRef: string): Promise<{ importRef: string }> {
    return this.call(SocialOperation.importPosts, () => {
      if (isPersonalProfile(accountRef)) throw notGiven();
      return { importRef: `sim_imp_${hex(accountRef)}` };
    });
  }

  postsImport(importRef: string): Promise<"running" | "done" | "failed"> {
    return this.call(SocialOperation.postsImport, () => {
      const [sim, kind, account] = importRef.split("_");
      if (sim !== "sim" || kind !== "imp" || !account) throw notFound();
      accountOf(unhex(account));
      return "done" as const;
    });
  }

  /** Posts made elsewhere, the same for the same account and days whenever they are asked for, with numbers that grow as the post ages. */
  posts(request: { accountRef: string; from: SocialDay; to: SocialDay; cursor: string | null }): Promise<{ posts: SocialChannelPost[]; nextCursor: string | null }> {
    return this.call(SocialOperation.posts, () => {
      const { channel } = accountOf(request.accountRef);
      const now = this.now();
      const all: SocialChannelPost[] = [];
      for (let day = Date.parse(request.to); day >= Date.parse(request.from); day -= DAY_MS) {
        const name = dayOf(day);
        if (seed(request.accountRef, name, "posted") >= 0.4) continue;
        const publishedAt = new Date(day + Math.floor(seed(request.accountRef, name, "hour") * 24) * 3_600_000);
        if (publishedAt.getTime() > now) continue;
        const kinds = KINDS[channel];
        const kind = kinds[Math.floor(seed(request.accountRef, name, "kind") * kinds.length)]!;
        const ref = `sim_ext_${hex(request.accountRef)}_${name}`;
        all.push({
          ref,
          postRef: null,
          channelPostId: `simcp-${channel}-${hex(request.accountRef).slice(-12)}-${name}`,
          url: `https://social.example.test/${channel}/${name}`,
          publishedAt,
          text: `Simulated ${kind} post of ${name}`,
          kind,
          pictureRef: kind === "text" ? null : `sim_pic_${colourOf(ref)}`,
          ...numbersOf(channel, kind, ref, (now - publishedAt.getTime()) / 3_600_000),
          readAt: new Date(now),
        });
      }
      const start = request.cursor === null ? 0 : Number(request.cursor);
      if (!Number.isInteger(start) || start < 0) throw new ProviderRejected(ProviderErrorCode.invalidRequest);
      const end = start + POSTS_PAGE;
      return { posts: all.slice(start, end), nextCursor: end < all.length ? String(end) : null };
    });
  }

  /** The posts this simulator published, read by what their refs say. It keeps no state, so it cannot say when: `publishedAt` is null and the numbers do not move. */
  postsByRef(request: { accountRef: string; postRefs: string[] }): Promise<SocialChannelPost[]> {
    return this.call(SocialOperation.postsByRef, () => {
      accountOf(request.accountRef);
      return request.postRefs.flatMap((ref): SocialChannelPost[] => {
        const [sim, kind, outcome, channel, key] = ref.split("_");
        if (sim !== "sim" || kind !== "post" || outcome === "refused" || !isChannel(channel) || !key) return [];
        return [{ ref, postRef: ref, channelPostId: `simcp-${channel}-${key}`, url: `https://social.example.test/${channel}/${key}`, publishedAt: null, text: null, kind: "picture", pictureRef: null, ...numbersOf(channel, "picture", ref, 24 * 7), readAt: new Date(this.now()) }];
      });
    });
  }

  /** One row per day up to today; today's grows through the day. */
  accountDays(request: { accountRef: string; from: SocialDay; to: SocialDay }): Promise<SocialAccountDay[]> {
    return this.call(SocialOperation.accountDays, () => {
      const { channel } = accountOf(request.accountRef);
      const now = this.now();
      const days: SocialAccountDay[] = [];
      for (let day = Date.parse(request.from); day <= Date.parse(request.to) && day <= now; day += DAY_MS) {
        const name = dayOf(day);
        const part = Math.min(1, (now - day) / DAY_MS);
        const reach = Math.round((300 + seed(request.accountRef, name, "reach") * 2_700) * part);
        const likes = Math.round(reach * (0.02 + seed(request.accountRef, name, "likes") * 0.05));
        const followers = 1_000 + Math.round(seed(request.accountRef, "followers") * 5_000) + Math.floor((day / DAY_MS - 20_000) * (3 + seed(request.accountRef, "growth") * 10));
        days.push({
          day: name,
          followers,
          metrics: given(channel, { impressions: Math.round(reach * 1.4), reach, views: Math.round(reach * 1.2), likes, comments: Math.round(likes * 0.12), shares: Math.round(likes * 0.06), saves: Math.round(likes * 0.09), clicks: Math.round(reach * 0.012) }),
          posts: seed(request.accountRef, name, "posted") < 0.4 ? 1 : 0,
        });
      }
      return days;
    });
  }

  audience(accountRef: string): Promise<SocialAudienceSegment[]> {
    return this.call(SocialOperation.audience, () => {
      accountOf(accountRef);
      if (isPersonalProfile(accountRef)) throw notGiven();
      return SOCIAL_AUDIENCE_KINDS.flatMap((kind) => AUDIENCE[kind].map(([segment, share]) => ({ kind, segment, share })));
    });
  }

  comments(request: { accountRef: string; channelPostId: string; cursor: string | null }): Promise<{ comments: SocialComment[]; nextCursor: string | null }> {
    return this.call(SocialOperation.comments, () => {
      accountOf(request.accountRef);
      const now = this.now();
      const count = Math.floor(seed(request.channelPostId, "comments") * 12);
      const all = Array.from({ length: count }, (_, index): SocialComment => {
        const id = `simcm-${request.channelPostId}-${String(index + 1)}`;
        const replies: SocialComment[] = index % 4 === 0 ? [{ id: `${id}-r1`, author: "Simulated account", fromOwner: true, text: "Simulated reply", at: new Date(now - index * 3_600_000), likes: 0, replyCount: 0, replies: [] }] : [];
        return { id, author: `Simulated Person ${String(index + 1)}`, fromOwner: false, text: `Simulated comment ${String(index + 1)}`, at: new Date(now - (index + 1) * 3_600_000), likes: Math.floor(seed(id) * 9), replyCount: replies.length, replies };
      });
      const start = request.cursor === null ? 0 : Number(request.cursor);
      if (!Number.isInteger(start) || start < 0) throw new ProviderRejected(ProviderErrorCode.invalidRequest);
      const end = start + COMMENTS_PAGE;
      return { comments: all.slice(start, end), nextCursor: end < all.length ? String(end) : null };
    });
  }

  /** A square of one colour, the one the ref names. `sim_pic_gone` is a picture the channel no longer serves. */
  picture(pictureRef: string): Promise<Buffer | null> {
    return this.call(SocialOperation.picture, () => {
      const [sim, kind, colour] = pictureRef.split("_");
      if (sim !== "sim" || kind !== "pic" || !colour) throw notFound();
      return /^[0-9a-f]{6}$/.test(colour) ? solidPng(320, Buffer.from(colour, "hex")) : null;
    });
  }

  readWebhook(request: SocialWebhookRequest): SocialWebhookEvent {
    const eventId = verifyStandardWebhook(request, this.options.webhookSecret, (this.options.now ?? Date.now)());
    const body = parseSocialWebhookBody(request.rawBody) as Partial<{ type: string; postRef: string; accountRef: string }>;
    if (body.type === "post" && typeof body.postRef === "string") return { kind: "post", eventId, postRef: body.postRef, post: postOf(body.postRef) };
    if (body.type === "account_disconnected" && typeof body.accountRef === "string") return { kind: "account_disconnected", eventId, accountRef: body.accountRef };
    if (body.type === "numbers_changed" && typeof body.accountRef === "string") return { kind: "numbers_changed", eventId, accountRef: body.accountRef };
    return { kind: "ignored", eventId };
  }

  /** A signed webhook as this simulator would send it: for tests and for trying the flow locally. */
  webhook(body: SimulatedSocialWebhookBody, id: string = randomUUID()): SocialWebhookRequest {
    if (!this.options.webhookSecret) throw new Error("The simulated social provider needs a webhook secret to sign with.");
    return signStandardWebhook(JSON.stringify(body), this.options.webhookSecret, id, (this.options.now ?? Date.now)());
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }

  private call<T>(operation: string, run: () => T | Promise<T>): Promise<T> {
    return callProvider({ provider: this.name, operation, log: this.options.log, policy: { attempts: 1 } }, async () => {
      await simulatedWait(this.options.callDelayMs);
      return run();
    });
  }
}

function connectionOf(ref: string): { channel: SocialChannel; id: string } {
  const [sim, kind, channel, id] = ref.split("_");
  if (sim !== "sim" || kind !== "con" || !isChannel(channel) || !id) throw notFound();
  return { channel, id };
}

function accountOf(ref: string): { channel: SocialChannel; optionId: string } {
  const [sim, kind, channel, id, optionId] = ref.split("_");
  if (sim !== "sim" || kind !== "acc" || !isChannel(channel) || !id || !optionId) throw notFound();
  return { channel, optionId };
}

/** A post as it stands once the channel has answered: what its ref says. */
function postOf(ref: string): SocialPost {
  const [sim, kind, outcome, channel, key, reference] = ref.split("_");
  if (sim !== "sim" || kind !== "post" || !isChannel(channel) || !key || !reference || !["ok", "slow", "refused"].includes(outcome ?? "")) throw notFound();
  const ours = Buffer.from(reference, "hex").toString("utf8");
  if (outcome === "refused") return { ref, state: "failed", url: null, failure: "content_refused", reference: ours };
  return { ref, state: "published", url: `https://social.example.test/${channel}/${key}`, failure: null, reference: ours };
}

const notGiven = () => new ProviderRejected(SocialErrorCode.notGiven);
const hex = (value: string) => Buffer.from(value).toString("hex");
const unhex = (value: string) => Buffer.from(value, "hex").toString("utf8");
const dayOf = (ms: number): SocialDay => new Date(ms).toISOString().slice(0, 10);
/** A number from 0 (included) to 1, the same for the same words. */
const seed = (...parts: string[]) => createHash("sha256").update(parts.join("|")).digest().readUInt32BE(0) / 2 ** 32;
const colourOf = (ref: string) => createHash("sha256").update(ref).digest("hex").slice(0, 6);

/** A LinkedIn personal profile: the one kind of account a channel gives no past posts and no audience for. */
function isPersonalProfile(accountRef: string): boolean {
  const { channel, optionId } = accountOf(accountRef);
  return channel === "linkedin" && optionId === "member";
}

/** The numbers with the ones this channel does not give left as null. */
function given(channel: SocialChannel, numbers: Record<SocialMetric, number>): SocialMetrics {
  return Object.fromEntries(SOCIAL_METRICS.map((metric) => [metric, NOT_GIVEN[channel].includes(metric) ? null : numbers[metric]])) as SocialMetrics;
}

/** A post's numbers at an age: they rise fast, then level off, as a real post's do. */
function numbersOf(channel: SocialChannel, kind: SocialPostKind, ref: string, ageHours: number): Pick<SocialChannelPost, "metrics" | "averageWatchSeconds" | "completionRate"> {
  const grown = 1 - Math.exp(-Math.max(0, ageHours) / 36);
  const reach = Math.round((200 + seed(ref, "reach") * 4_000) * grown);
  const likes = Math.round(reach * (0.02 + seed(ref, "likes") * 0.06));
  const video = kind === "video" && (channel === "tiktok" || channel === "facebook");
  return {
    metrics: given(channel, { impressions: Math.round(reach * 1.3), reach, views: Math.round(reach * (kind === "video" ? 1.6 : 1.1)), likes, comments: Math.round(likes * 0.1), shares: Math.round(likes * 0.05), saves: Math.round(likes * 0.08), clicks: Math.round(reach * 0.01) }),
    averageWatchSeconds: video ? Math.round(4 + seed(ref, "watch") * 20) : null,
    completionRate: video ? Math.round((0.15 + seed(ref, "end") * 0.5) * 100) / 100 : null,
  };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

/** A PNG of one colour, `size` pixels square: a real picture, so storing it runs the same checks as a channel's. */
function solidPng(size: number, rgb: Buffer): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([head, body, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: size }, () => rgb))]);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: size }, () => row)))), chunk("IEND", Buffer.alloc(0))]);
}
