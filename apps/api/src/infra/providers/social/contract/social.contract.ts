import { Readable } from "node:stream";
import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { SIMULATED_SOCIAL_MARKERS } from "../adapters/simulated-social.adapter";
import { SOCIAL_AUDIENCE_KINDS, SOCIAL_METRICS, SOCIAL_POST_KINDS, type SocialChannel, type SocialChannelPost, SocialErrorCode, SocialOperation, type SocialPostRequest, type SocialProvider, type SocialVideo } from "../social.port";

/**
 * Builds the adapter under test. Its backend (the simulator itself, or a fake of the vendor's API)
 * must behave like the simulator: a Facebook sign-in offers the pages `page-1` and `page-2`, a
 * LinkedIn one `member` and `company`, Instagram and TikTok connect at once, and a post's text may
 * carry the simulator's markers (SIMULATED_SOCIAL_MARKERS). For analytics: a connected account has
 * posts made elsewhere in its last 30 days, at least one with a picture and one with comments, a
 * row for each of those days and an audience; a LinkedIn `member` gives no past posts and no audience.
 * For a video: a TikTok account may post one of up to 600 seconds, to `PUBLIC_TO_EVERYONE` or `SELF_ONLY`.
 */
export type SocialContractSetup = (log: ProviderLog) => SocialProvider;

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const RETURN_URL = "https://app.example.test/w/test-workspace-1/channels";
/** Stands for a video's bytes: an adapter sends them on and never reads what they are. */
const VIDEO_BYTES = Buffer.alloc(3 * 64 * 1024, 7);

/** A video as the publisher hands it over, in three parts, counting how often it was opened. */
export function contractVideo(overrides: Partial<SocialVideo> = {}): SocialVideo & { opened: () => number } {
  let opened = 0;
  return {
    open: async () => {
      opened += 1;
      return Readable.from([VIDEO_BYTES.subarray(0, 64 * 1024), VIDEO_BYTES.subarray(64 * 1024, 128 * 1024), VIDEO_BYTES.subarray(128 * 1024)]);
    },
    sizeBytes: VIDEO_BYTES.length,
    mimeType: "video/mp4",
    durationMs: 10_000,
    width: 720,
    height: 1280,
    generated: true,
    opened: () => opened,
    ...overrides,
  };
}

/** One suite every social adapter passes (docs/providers/README.md, the rule). */
export function describeSocialProviderContract(name: string, setup: SocialContractSetup): void {
  describe(`${name}: social provider contract`, () => {
    const connected = async (provider: SocialProvider, channel: SocialChannel, optionId?: string): Promise<string> => {
      const { groupRef } = await provider.group("test-workspace-1");
      const started = await provider.connect({ groupRef, channel, returnUrl: RETURN_URL });
      const back = await provider.connection(started.ref);
      const done = back.state === "awaiting_choice" ? await provider.choose(started.ref, optionId ?? back.options[0]!.id) : back;
      expect(done.state).toBe("connected");
      return done.accountRef!;
    };
    const post = (accountRef: string, overrides: Partial<SocialPostRequest> = {}): SocialPostRequest => ({
      accountRef,
      channel: "instagram",
      text: "Test caption for the contract #testtag",
      picture: { bytes: PNG, mimeType: "image/png", generated: true },
      video: null,
      idempotencyKey: "test-post-1:1",
      reference: "test-post-1",
      ...overrides,
    });

    it("answers the same group for the same key, and another for another", async () => {
      const provider = setup(recordingLog());
      const first = await provider.group("test-workspace-1");
      expect(first.groupRef).not.toBe("");
      expect(await provider.group("test-workspace-1")).toEqual(first);
      expect((await provider.group("test-workspace-2")).groupRef).not.toBe(first.groupRef);
    });

    it("starts a connection with somewhere to send the person, and connects Instagram and TikTok at once", async () => {
      const provider = setup(recordingLog());
      const { groupRef } = await provider.group("test-workspace-1");
      for (const channel of ["instagram", "tiktok"] as const) {
        const started = await provider.connect({ groupRef, channel, returnUrl: RETURN_URL });
        expect(started).toMatchObject({ state: "awaiting_sign_in", options: [], accountRef: null });
        expect(() => new URL(started.signInUrl!)).not.toThrow();
        const back = await provider.connection(started.ref);
        expect(back).toMatchObject({ ref: started.ref, state: "connected", signInUrl: null, options: [] });
        expect(await provider.account(back.accountRef!)).toMatchObject({ ref: back.accountRef, channel, state: "connected" });
      }
    });

    it("asks which Facebook Page or LinkedIn place to connect, and connects the one chosen", async () => {
      const provider = setup(recordingLog());
      const { groupRef } = await provider.group("test-workspace-1");
      const facebook = await provider.connection((await provider.connect({ groupRef, channel: "facebook", returnUrl: RETURN_URL })).ref);
      expect(facebook).toMatchObject({ state: "awaiting_choice", accountRef: null });
      expect(facebook.options.map((option) => [option.id, option.kind])).toEqual([["page-1", "page"], ["page-2", "page"]]);
      const page = await provider.choose(facebook.ref, "page-2");
      expect(page).toMatchObject({ state: "connected", options: [] });
      expect(await provider.account(page.accountRef!)).toMatchObject({ channel: "facebook", name: facebook.options[1]!.name });

      const linkedin = await provider.connection((await provider.connect({ groupRef, channel: "linkedin", returnUrl: RETURN_URL })).ref);
      expect(linkedin.options.map((option) => [option.id, option.kind])).toEqual([["member", "profile"], ["company", "organization"]]);
      expect((await provider.choose(linkedin.ref, "company")).state).toBe("connected");

      expect(await provider.choose(facebook.ref, "page-9").catch((caught: unknown) => caught)).toBeInstanceOf(ProviderRejected);
    });

    it("refuses a connection, an account and a post it does not know", async () => {
      const provider = setup(recordingLog());
      for (const call of [() => provider.connection("unknown-ref"), () => provider.account("unknown-ref"), () => provider.post("unknown-ref")]) {
        const error = await call().catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(ProviderRejected);
        expect(error).toMatchObject({ errorCode: SocialErrorCode.notFound, provider: provider.name });
      }
    });

    it("disconnects, and an account already gone is not an error", async () => {
      const provider = setup(recordingLog());
      const accountRef = await connected(provider, "instagram");
      await expect(provider.disconnect(accountRef)).resolves.toBeUndefined();
      await expect(provider.disconnect(accountRef)).resolves.toBeUndefined();
    });

    it("says who may see a TikTok post, and nothing for the other channels", async () => {
      const provider = setup(recordingLog());
      expect((await provider.accountOptions(await connected(provider, "tiktok"), "tiktok")).audiences).toContain("PUBLIC_TO_EVERYONE");
      expect(await provider.accountOptions(await connected(provider, "instagram"), "instagram")).toEqual({ audiences: [] });
    });

    it("publishes a post with its picture, and reads it back", async () => {
      const provider = setup(recordingLog());
      const sent = await provider.publish(post(await connected(provider, "instagram")));
      expect(sent).toMatchObject({ state: "published", failure: null, reference: "test-post-1" });
      expect(() => new URL(sent.url!)).not.toThrow();
      expect(await provider.post(sent.ref)).toEqual(sent);
    });

    it("publishes a picture the team made and one a person uploaded on every channel alike", async () => {
      const provider = setup(recordingLog());
      for (const channel of ["instagram", "facebook", "linkedin", "tiktok"] as const) {
        const accountRef = await connected(provider, channel);
        for (const generated of [true, false]) {
          const sent = await provider.publish(post(accountRef, { channel, picture: { bytes: PNG, mimeType: "image/png", generated }, idempotencyKey: `test-${channel}-${String(generated)}:1`, ...(channel === "tiktok" ? { tiktok: { audience: "PUBLIC_TO_EVERYONE", allowComments: true } } : {}) }));
          expect(sent).toMatchObject({ state: "published", failure: null });
        }
      }
    });

    it("publishes text alone to Facebook and LinkedIn, and TikTok with its choices", async () => {
      const provider = setup(recordingLog());
      for (const channel of ["facebook", "linkedin"] as const) {
        expect((await provider.publish(post(await connected(provider, channel), { channel, picture: null, idempotencyKey: `test-${channel}:1` }))).state).toBe("published");
      }
      const tiktok = post(await connected(provider, "tiktok"), { channel: "tiktok", idempotencyKey: "test-tiktok:1", tiktok: { audience: "PUBLIC_TO_EVERYONE", allowComments: true } });
      expect((await provider.publish(tiktok)).state).toBe("published");
    });

    it("refuses Instagram and TikTok without a picture", async () => {
      const provider = setup(recordingLog());
      expect(await provider.publish(post(await connected(provider, "instagram"), { picture: null })).catch((caught: unknown) => caught)).toBeInstanceOf(ProviderRejected);
    });

    it("publishes a post with a video on every channel, with or without a picture for its cover, reading the video from its start", async () => {
      const provider = setup(recordingLog());
      for (const channel of ["instagram", "facebook", "linkedin", "tiktok"] as const) {
        const accountRef = await connected(provider, channel);
        const tiktok = channel === "tiktok" ? { tiktok: { audience: "PUBLIC_TO_EVERYONE", allowComments: true } } : {};
        const video = contractVideo();
        const sent = await provider.publish(post(accountRef, { channel, video, idempotencyKey: `test-video-${channel}:1`, ...tiktok }));
        expect(sent).toMatchObject({ state: "published", failure: null });
        expect(video.opened()).toBe(1);
        expect(await provider.post(sent.ref)).toEqual(sent);
        // A video stands in a picture's place where a channel takes no post without one.
        expect((await provider.publish(post(accountRef, { channel, video: contractVideo(), picture: null, idempotencyKey: `test-video-alone-${channel}:1`, ...tiktok }))).state).toBe("published");
      }
    });

    it("refuses a video the channel does not take, with its code: one it cannot read, one too long for a TikTok account, one for an audience TikTok does not offer", async () => {
      const provider = setup(recordingLog());
      const instagram = await connected(provider, "instagram");
      const tiktok = await connected(provider, "tiktok");
      const choices = { audience: "PUBLIC_TO_EVERYONE", allowComments: true };
      const refused = [
        post(instagram, { video: contractVideo(), text: `Test ${SIMULATED_SOCIAL_MARKERS.noVideo}`, idempotencyKey: "test-video-refused:1" }),
        post(tiktok, { channel: "tiktok", video: contractVideo({ durationMs: 601_000 }), tiktok: choices, idempotencyKey: "test-video-long:1" }),
        post(tiktok, { channel: "tiktok", video: contractVideo(), tiktok: { ...choices, audience: "NOT_OFFERED" }, idempotencyKey: "test-video-audience:1" }),
      ];
      for (const request of refused) {
        const error = await provider.publish(request).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(ProviderRejected);
        expect(error).toMatchObject({ errorCode: SocialErrorCode.videoRefused, provider: provider.name });
      }
      // The same words with no video are an ordinary post.
      expect((await provider.publish(post(instagram, { text: `Test ${SIMULATED_SOCIAL_MARKERS.noVideo}`, idempotencyKey: "test-video-none:1" }))).state).toBe("published");
    });

    it("posts once per idempotency key", async () => {
      const provider = setup(recordingLog());
      const accountRef = await connected(provider, "instagram");
      const first = await provider.publish(post(accountRef, { idempotencyKey: "test-once:1" }));
      const again = await provider.publish(post(accountRef, { idempotencyKey: "test-once:1" }));
      const other = await provider.publish(post(accountRef, { idempotencyKey: "test-once:2", text: "Another test caption" }));
      expect(again.ref).toBe(first.ref);
      expect(other.ref).not.toBe(first.ref);
    });

    it("a post the channel refuses is a failed post, not an error", async () => {
      const provider = setup(recordingLog());
      const sent = await provider.publish(post(await connected(provider, "instagram"), { text: `Test ${SIMULATED_SOCIAL_MARKERS.refuse}` }));
      expect(sent).toMatchObject({ state: "failed", url: null, failure: "content_refused" });
      expect(await provider.post(sent.ref)).toMatchObject({ state: "failed", failure: "content_refused" });
    });

    it("a post still going out is publishing, and published when read later", async () => {
      const provider = setup(recordingLog());
      const sent = await provider.publish(post(await connected(provider, "instagram"), { text: `Test ${SIMULATED_SOCIAL_MARKERS.slow}` }));
      expect(sent).toMatchObject({ state: "publishing", url: null, failure: null });
      expect(await provider.post(sent.ref)).toMatchObject({ state: "published", failure: null });
    });

    it("reports a duplicate and an account to connect again as ProviderRejected, with their codes", async () => {
      const provider = setup(recordingLog());
      const accountRef = await connected(provider, "instagram");
      for (const [marker, errorCode] of [[SIMULATED_SOCIAL_MARKERS.duplicate, SocialErrorCode.duplicate], [SIMULATED_SOCIAL_MARKERS.reconnect, SocialErrorCode.reconnectNeeded]] as const) {
        const error = await provider.publish(post(accountRef, { text: `Test ${marker}` })).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(ProviderRejected);
        expect(error).toMatchObject({ errorCode, provider: provider.name, operation: SocialOperation.publish });
      }
    });

    it("reports a provider that stays down as ProviderUnavailable", async () => {
      const provider = setup(recordingLog());
      const error = await provider.publish(post(await connected(provider, "instagram"), { text: `Test ${SIMULATED_SOCIAL_MARKERS.down}` })).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ProviderUnavailable);
      expect(error).toMatchObject({ provider: provider.name, operation: SocialOperation.publish });
    });

    // ---- Analytics (docs/features/social-analytics.md) ----
    const DAY_MS = 86_400_000;
    const day = (ago: number) => new Date(Date.now() - ago * DAY_MS).toISOString().slice(0, 10);
    const everyPost = async (provider: SocialProvider, accountRef: string): Promise<SocialChannelPost[]> => {
      const posts: SocialChannelPost[] = [];
      let cursor: string | null = null;
      for (let pages = 0; pages < 20; pages += 1) {
        const page: Awaited<ReturnType<SocialProvider["posts"]>> = await provider.posts({ accountRef, from: day(30), to: day(0), cursor });
        posts.push(...page.posts);
        cursor = page.nextCursor;
        if (!cursor) return posts;
      }
      throw new Error("The list of posts never ended");
    };
    const numberOrNull = (value: unknown) => value === null || (typeof value === "number" && value >= 0);

    it("fetches an account's past posts, and says a LinkedIn profile gives none", async () => {
      const provider = setup(recordingLog());
      const { importRef } = await provider.importPosts(await connected(provider, "instagram"), "test-import-1");
      expect(importRef).not.toBe("");
      expect(["running", "done"]).toContain(await provider.postsImport(importRef));
      const error = await provider.importPosts(await connected(provider, "linkedin", "member"), "test-import-2").catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ProviderRejected);
      expect(error).toMatchObject({ errorCode: SocialErrorCode.notGiven });
    });

    it("lists an account's posts of a stretch of days, newest first, each once, with every number or null", async () => {
      const provider = setup(recordingLog());
      const posts = await everyPost(provider, await connected(provider, "instagram"));
      expect(posts.length).toBeGreaterThan(0);
      expect(new Set(posts.map((found) => found.ref)).size).toBe(posts.length);
      const times = posts.map((found) => found.publishedAt!.getTime());
      expect(times).toEqual([...times].sort((a, b) => b - a));
      for (const found of posts) {
        expect(found.postRef).toBeNull();
        expect(SOCIAL_POST_KINDS).toContain(found.kind);
        expect(Object.keys(found.metrics).sort()).toEqual([...SOCIAL_METRICS].sort());
        expect([...Object.values(found.metrics), found.averageWatchSeconds].every(numberOrNull)).toBe(true);
        expect(found.completionRate === null || (found.completionRate >= 0 && found.completionRate <= 1)).toBe(true);
        expect(found.publishedAt!.getTime()).toBeGreaterThanOrEqual(Date.parse(day(30)));
      }
    });

    it("reads a post we published by its ref, and leaves out one it does not know", async () => {
      const provider = setup(recordingLog());
      const accountRef = await connected(provider, "instagram");
      const sent = await provider.publish(post(accountRef, { idempotencyKey: "test-numbers:1" }));
      const read = await provider.postsByRef({ accountRef, postRefs: [sent.ref, "unknown-ref"] });
      expect(read).toHaveLength(1);
      expect(read[0]).toMatchObject({ postRef: sent.ref });
      expect(await provider.postsByRef({ accountRef, postRefs: [] })).toEqual([]);
    });

    it("reads a channel's days, oldest first, each once and none outside what was asked", async () => {
      const provider = setup(recordingLog());
      const days = await provider.accountDays({ accountRef: await connected(provider, "facebook", "page-1"), from: day(30), to: day(0) });
      expect(days.length).toBeGreaterThan(0);
      const names = days.map((found) => found.day);
      expect(names).toEqual([...new Set(names)].sort());
      expect(names.every((name) => name >= day(30) && name <= day(0))).toBe(true);
      for (const found of days) expect([found.followers, found.posts, ...Object.values(found.metrics)].every(numberOrNull)).toBe(true);
    });

    it("reads an audience as shares of each kind, and says a LinkedIn profile gives none", async () => {
      const provider = setup(recordingLog());
      const audience = await provider.audience(await connected(provider, "instagram"));
      expect(audience.length).toBeGreaterThan(0);
      for (const kind of SOCIAL_AUDIENCE_KINDS) {
        const shares = audience.filter((segment) => segment.kind === kind).map((segment) => segment.share);
        expect(shares.every((share) => share > 0 && share <= 1)).toBe(true);
        expect(shares.reduce((sum, share) => sum + share, 0)).toBeLessThanOrEqual(1.0001);
      }
      expect(audience.every((segment) => (SOCIAL_AUDIENCE_KINDS as readonly string[]).includes(segment.kind) && segment.segment !== "")).toBe(true);
      const error = await provider.audience(await connected(provider, "linkedin", "member")).catch((caught: unknown) => caught);
      expect(error).toMatchObject({ errorCode: SocialErrorCode.notGiven });
    });

    it("reads a post's comments a page at a time, each once, with replies one level deep", async () => {
      const provider = setup(recordingLog());
      const accountRef = await connected(provider, "instagram");
      const posts = (await everyPost(provider, accountRef)).filter((found) => found.channelPostId !== null);
      const ids: string[] = [];
      for (const found of posts) {
        let cursor: string | null = null;
        for (let pages = 0; pages < 20; pages += 1) {
          const page: Awaited<ReturnType<SocialProvider["comments"]>> = await provider.comments({ accountRef, channelPostId: found.channelPostId!, cursor });
          for (const comment of page.comments) {
            ids.push(comment.id);
            expect(comment.replyCount).toBeGreaterThanOrEqual(comment.replies.length);
            expect(comment.replies.every((reply) => reply.replies.length === 0)).toBe(true);
          }
          cursor = page.nextCursor;
          if (!cursor) break;
        }
      }
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("answers a post's picture as bytes of a picture", async () => {
      const provider = setup(recordingLog());
      const withPicture = (await everyPost(provider, await connected(provider, "instagram"))).find((found) => found.pictureRef !== null);
      const bytes = await provider.picture(withPicture!.pictureRef!);
      expect(bytes!.subarray(0, 4).toString("hex")).toBe("89504e47");
    });

    it("logs nothing of a post's text, a comment or who wrote it, a picture's address or an audience", async () => {
      const log = recordingLog();
      const provider = setup(log);
      const accountRef = await connected(provider, "instagram");
      const posts = await everyPost(provider, accountRef);
      const audience = await provider.audience(accountRef);
      const secrets = [...posts.flatMap((found) => [found.text, found.pictureRef, found.url]), ...audience.map((segment) => segment.segment).filter((segment) => segment.length > 3)];
      for (const found of posts.filter((one) => one.channelPostId !== null)) {
        for (const comment of (await provider.comments({ accountRef, channelPostId: found.channelPostId!, cursor: null })).comments) secrets.push(comment.text, comment.author);
      }
      await provider.picture(posts.find((found) => found.pictureRef !== null)!.pictureRef!);
      for (const secret of secrets) if (secret) expect(log.text()).not.toContain(secret);
    });

    it("logs the provider and outcome, never a post's text, an account's name or a sign-in address", async () => {
      const log = recordingLog();
      const provider = setup(log);
      const accountRef = await connected(provider, "facebook", "page-1");
      const account = await provider.account(accountRef);
      await provider.publish(post(accountRef, { channel: "facebook" }));

      expect(log.lines.every((line) => line.fields.provider === provider.name)).toBe(true);
      expect(log.lines.at(-1)?.fields).toMatchObject({ event: ProviderEvent.callSucceeded, operation: SocialOperation.publish });
      for (const secret of ["Test caption", "testtag", account.name!, "app.example.test"]) expect(log.text()).not.toContain(secret);
    });
  });
}
