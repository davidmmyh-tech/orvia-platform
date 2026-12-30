import sharp from "sharp";
import { MEDIA_MODEL, MediaErrorCode } from "@/infra/providers/media/media.port";
import { SIMULATED_MEDIA_COST, SIMULATED_MEDIA_MODELS, SIMULATED_TIERED_IMAGE_MODEL, type SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { ProviderUnavailable } from "@/infra/providers/provider-error";
import { FILE_STORAGE } from "@/infra/providers/storage/file-storage.port";
import type { SimulatedStorage } from "@/infra/providers/storage/adapters/simulated-storage.adapter";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { AppException } from "@/common/errors/app-exception";
import { Files, filesRules } from "@/modules/core/files/files.module";
import { AiMediaModels, type ImageAction, type MediaAction, MediaRunner, VIDEO_JOIN_HOLD_MICRO_USD, type VideoAction } from "@/modules/core/ai/ai.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** One credit covers a tenth of a cent, so the simulator's cent a picture is 10 credits. */
const CREDIT_MICRO_USD = 1_000;
const SETTINGS = { textModel: null, creditMicroUsd: CREDIT_MICRO_USD, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };

/** docs/features/ai-media.md */
describe("AI media: pictures, 3D models and videos (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.app.close();
  });

  const media = () => t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
  const storage = () => t.app.get<SimulatedStorage>(FILE_STORAGE);
  const runner = () => t.app.get(MediaRunner, { strict: false });
  const state = async () => (await admin.get("/v1/admin/ai-settings").expect(200)).body.data;
  async function save(body: Record<string, unknown> = {}, status = 200) {
    const revision = (await state()).setting?.revision ?? 0;
    return admin.put("/v1/admin/ai-settings", { revision, ...SETTINGS, ...body }).expect(status);
  }

  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    await t.setFlag("ai_media", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await save();
    media().failWith = null;
    media().factsFailWith = null;
    media().factsNow.clear();
    media().requests.length = 0;
    media().joins.length = 0;
    media().joinFailWith = null;
    storage().failWith = null;
  });

  /** An account with 1,000 credits and room for files. */
  async function account(limits: { credits?: number; storageMb?: { unlimited: boolean; max?: number } } = {}) {
    const a = await fx.account();
    const credits = limits.credits ?? 1_000;
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: limits.storageMb ?? { unlimited: true } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * DAY_MS), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    const picture = (more: Partial<ImageAction> = {}): ImageAction => ({ kind: "image", accountId: a.accountId, workspaceId, userId: a.owner.id, action: "design.make", use: "post", prompt: "a paper cup on a table", width: 512, height: 512, format: "png", ...more });
    const balance = async () => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly;
    return { ...a, workspaceId, picture, balance };
  }
  const refusal = async (action: MediaAction): Promise<AppException> => {
    const error: unknown = await runner().start(action).then(
      () => null,
      (thrown: unknown) => thrown,
    );
    if (!(error instanceof AppException)) throw new Error("The action was not refused");
    return error;
  };

  describe("making a picture", () => {
    it("holds what it may cost, keeps the file in the workspace, and charges what it cost", async () => {
      const a = await account();
      const run = await runner().start(a.picture());
      // A cent held: 10 credits.
      expect(await a.balance()).toBe(990);
      const outcome = await run.run();

      expect(outcome).toMatchObject({ status: "complete", credits: 10, costMicroUsd: SIMULATED_MEDIA_COST.image, provider: "simulated", model: SIMULATED_MEDIA_MODELS.image });
      expect(outcome.file).toMatchObject({ kind: "generated_design", mimeType: "image/png", width: 512, height: 512, hasThumbnail: true, uploadedByName: a.owner.name });
      expect(await a.balance()).toBe(990);

      // The person finds it with the workspace's other files; it counts against storage only once saved.
      const listed = (await a.browser.get(`/v1/workspaces/${a.workspaceId}/files`).expect(200)).body.data;
      expect(listed.items.map((item: { id: string }) => item.id)).toEqual([outcome.file!.id]);
      expect(listed.workspaceBytes).toBe(0);
      expect(listed.items[0].expiresAt).toEqual(expect.any(String));
      const bytes = (await a.browser.get(`/v1/workspaces/${a.workspaceId}/files/${outcome.file!.id}/content`).buffer(true).expect(200)).body as Buffer;
      expect(await sharp(bytes).metadata()).toMatchObject({ width: 512, height: 512, format: "png" });

      const call = await t.prisma.aiCall.findFirstOrThrow({ where: { kind: "image" } });
      expect(call).toMatchObject({ action: "design.make", accountId: a.accountId, workspaceId: a.workspaceId, status: "complete", holdMicroUsd: SIMULATED_MEDIA_COST.image, holdCredits: 10, costMicroUsd: SIMULATED_MEDIA_COST.image, costSource: "provider", credits: 10, inputTokens: 0 });
      expect(call.taskId).toMatch(/\S/);
      expect((await state()).today.spentMicroUsd).toBe(SIMULATED_MEDIA_COST.image);
    });

    it("holds the dearest price the request can reach, and gives back what was not used", async () => {
      await save({ imageModel: SIMULATED_TIERED_IMAGE_MODEL });
      const a = await account();
      const photo = { bytes: Buffer.from("x"), mimeType: "image/png" as const };

      // High quality, over 2 megapixels, three pictures sent (two charged for): 80,000 + 10,000 held.
      const run = await runner().start(a.picture({ quality: "high", width: 2048, height: 2048, inputs: [photo, photo, photo] }));
      expect(await a.balance()).toBe(910);
      const outcome = await run.run();
      // The simulator charges 40,000 for a high-quality picture: 40 credits, the rest given back.
      expect(outcome).toMatchObject({ status: "complete", credits: 40, model: SIMULATED_TIERED_IMAGE_MODEL });
      expect(await a.balance()).toBe(960);
      expect(media().requests.at(-1)).toMatchObject({ quality: "high", inputs: 3, width: 2048 });
    });

    it("asks for a picture at the quality its use is worth, holds that quality's price, and leaves a model without it to decide", async () => {
      await save({ imageModel: SIMULATED_TIERED_IMAGE_MODEL });
      const a = await account();
      const still = await runner().start(a.picture({ use: "video_still" }));
      expect(await a.balance()).toBe(990);
      await still.run();
      expect(media().requests.at(-1)).toMatchObject({ quality: "low" });
      expect(await runner().quote({ kind: "image", width: 512, height: 512, inputs: 0, use: "video_still" })).toBe(10);
      // This model has no medium quality: it is not told one, and its dearest price is held.
      const post = await runner().start(a.picture());
      expect(await a.balance()).toBe(950);
      await post.run();
      expect(media().requests.at(-1)!.quality).toBeUndefined();
    });

    it("charges the price that was held when the provider reports no cost", async () => {
      const a = await account();
      const outcome = await (await runner().start(a.picture({ prompt: "a cup +nocost" }))).run();
      expect(outcome).toMatchObject({ status: "complete", credits: 10, costMicroUsd: SIMULATED_MEDIA_COST.image });
      expect(await t.prisma.aiCall.findFirstOrThrow()).toMatchObject({ costSource: "rates" });
    });

    it("charges a cost above the hold, down to nothing left, and alerts staff", async () => {
      const a = await account({ credits: 100 });
      const outcome = await (await runner().start(a.picture({ prompt: "a cup +costly" }))).run();
      expect(outcome).toMatchObject({ status: "complete", costMicroUsd: 5_000_000, credits: 100 });
      expect(await a.balance()).toBe(0);
      const alerts = (await admin.get("/v1/admin/alerts").expect(200)).body.data.alerts as Array<{ kind: string }>;
      expect(alerts.map((alert) => alert.kind)).toContain("ai_cost_above_hold");
    });

    it("makes a 3D model from a photo, with materials", async () => {
      const a = await account();
      const run = await runner().start({ kind: "model3d", accountId: a.accountId, workspaceId: a.workspaceId, userId: null, action: "model.make", inputs: [{ bytes: Buffer.from("x"), mimeType: "image/jpeg" }], materials: true });
      // The model and every extra it lists: 350 credits held.
      expect(await a.balance()).toBe(650);
      const outcome = await run.run();
      expect(outcome).toMatchObject({ status: "complete", credits: 350 });
      expect(outcome.file).toMatchObject({ kind: "generated_model", mimeType: "model/gltf-binary", hasThumbnail: false, width: null, uploadedByName: null });
      const sent = await a.browser.get(`/v1/workspaces/${a.workspaceId}/files/${outcome.file!.id}/content`).expect(200);
      expect(sent.headers["content-disposition"]).toContain(".glb");
      expect(await t.prisma.aiCall.findFirstOrThrow()).toMatchObject({ kind: "model3d", action: "model.make" });
    });
  });

  describe("what is refused before anything is held", () => {
    it("the switch: off, nothing starts", async () => {
      const a = await account();
      await t.setFlag("ai_media", false);
      expect(await runner().available("image")).toBe(false);
      expect(await refusal(a.picture())).toMatchObject({ errorCode: "ai_media_closed" });
      expect(media().requests).toHaveLength(0);
      expect(await a.balance()).toBe(1_000);
      expect((await a.browser.get("/v1/flags").expect(200)).body.data.ai_media).toBe(false);

      await t.setFlag("ai_media", true);
      expect(await runner().available("image")).toBe(true);
    });

    it("the gate, a missing credit value, and prices that cannot be read", async () => {
      const a = await account();
      await save({ dailyCapMicroUsd: null });
      expect(await refusal(a.picture())).toMatchObject({ errorCode: "ai_unavailable" });
      await save({ creditMicroUsd: null });
      expect(await refusal(a.picture())).toMatchObject({ errorCode: "ai_unavailable" });
      await save();

      // Prices never read, and the provider cannot be asked. (Once read, the prices kept are used.)
      await t.prisma.aiMediaModel.deleteMany();
      media().factsFailWith = new ProviderUnavailable("provider_status_503");
      expect(await refusal(a.picture())).toMatchObject({ errorCode: "ai_unavailable" });
      expect(await runner().available("image")).toBe(false);
      expect(await a.balance()).toBe(1_000);

      // The provider is asked again a minute later, not on every request.
      media().factsFailWith = null;
      expect(await runner().available("image")).toBe(false);
      t.clock.advance(61_000);
      expect(await runner().available("image")).toBe(true);
    });

    it("a request the model cannot make, by field", async () => {
      const a = await account();
      expect((await refusal(a.picture({ width: 5000 }))).details).toEqual([{ field: "width", rule: "max" }]);
      expect((await refusal(a.picture({ quality: "high" }))).details).toEqual([{ field: "quality", rule: "isIn" }]);
      expect((await refusal(a.picture({ prompt: "  " }))).details).toEqual([{ field: "prompt", rule: "isNotEmpty" }]);
      expect((await refusal({ kind: "model3d", accountId: a.accountId, workspaceId: a.workspaceId, userId: null, action: "model.make" })).details).toEqual([{ field: "prompt", rule: "isNotEmpty" }]);
      expect(media().requests).toHaveLength(0);
    });

    it("an account with not enough credits", async () => {
      const full = await account();

      const poor = await fx.account("owner-2@example.test");
      await fx.setPlanLimits(poor.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 5 }, storageMb: { unlimited: true } });
      const now = t.clock.now();
      await t.prisma.creditBalance.create({ data: { accountId: poor.accountId, monthly: 5, packs: 0, allowance: 5, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * DAY_MS), updatedAt: now } });
      expect(await refusal({ ...full.picture(), accountId: poor.accountId, workspaceId: poor.workspaces[0]!.id, userId: poor.owner.id })).toMatchObject({ errorCode: "credits_exhausted" });
      expect(media().requests).toHaveLength(0);
    });
  });

  describe("a made file is temporary until it is saved", () => {
    const DAY = 24 * 60 * 60 * 1000;
    const bytesOf = async (workspaceId: string) => Number((await t.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } })).storageBytes);
    const expired = () => filesRules.find((rule) => rule.id === "files.made_unsaved")!;

    it("is made even with no room, waits 4 days uncounted, and is deleted on its day unless saved", async () => {
      await t.setFlag("brand_assets", true);
      const a = await account({ storageMb: { unlimited: false, max: 1 } });
      await t.prisma.workspace.update({ where: { id: a.workspaces[1]!.id }, data: { storageBytes: 1024 * 1024 } });
      const made = t.clock.now().getTime();
      const first = (await (await runner().start(a.picture())).run()).file!;
      const second = (await (await runner().start(a.picture())).run()).file!;
      expect(new Date(first.expiresAt!).getTime()).toBe(made + 4 * DAY);
      expect(await bytesOf(a.workspaceId)).toBe(0);

      // Full: it cannot be saved, and it stays until its day.
      const keep = (id: string) => a.browser.post(`/v1/workspaces/${a.workspaceId}/files/${id}/keep`);
      expect((await keep(first.id).expect(403)).body.errorCode).toBe("storage_full");
      expect((await a.browser.get(`/v1/workspaces/${a.workspaceId}/files`).expect(200)).body.data.items.map((f: { id: string }) => f.id).sort()).toEqual([first.id, second.id].sort());

      // With room it is saved: no date any more, counted from now, and saving again changes nothing.
      await t.prisma.workspace.update({ where: { id: a.workspaces[1]!.id }, data: { storageBytes: 0 } });
      expect((await keep(first.id).expect(200)).body.data).toMatchObject({ id: first.id, expiresAt: null, sizeBytes: first.sizeBytes });
      await keep(first.id).expect(200);
      expect(await bytesOf(a.workspaceId)).toBe(first.sizeBytes);
      expect(await t.prisma.workspaceFile.count({ where: { expiresAt: null } })).toBe(2);

      // Its day comes: the one nobody saved goes with its thumbnail, the saved one stays.
      t.clock.advance(4 * DAY + 1000);
      expect(await t.app.get(RetentionRunner, { strict: false }).run(expired(), { mode: "live" })).toMatchObject({ status: "ok", rowsDeleted: 2 });
      expect((await t.prisma.workspaceFile.findMany({ where: { kind: { not: "variant" } }, select: { id: true } })).map((f) => f.id)).toEqual([first.id]);
      expect(await bytesOf(a.workspaceId)).toBe(first.sizeBytes);
    });

    it("waits the days staff set, deleting an unsaved one frees nothing, and a member cannot save", async () => {
      await t.setFlag("brand_assets", true);
      const settings = (await admin.get("/v1/admin/storage/settings").expect(200)).body.data;
      await admin.put("/v1/admin/storage/settings", { baseStorageMb: settings.baseStorageMb, madeFileKeepDays: 10, revision: settings.revision }).expect(200);
      const a = await account();
      const made = t.clock.now().getTime();
      const file = (await (await runner().start(a.picture())).run()).file!;
      expect(new Date(file.expiresAt!).getTime()).toBe(made + 10 * DAY);

      const member = await fx.member(a.accountId, [a.workspaceId], "person-1@example.test");
      expect((await member.browser.post(`/v1/workspaces/${a.workspaceId}/files/${file.id}/keep`).expect(403)).body.errorCode).toBe("forbidden");
      await a.browser.delete(`/v1/workspaces/${a.workspaceId}/files/${file.id}`).expect(204);
      expect(await bytesOf(a.workspaceId)).toBe(0);
    });
  });

  describe("a call that makes nothing", () => {
    it("charges nothing, gives the hold back and keeps no file", async () => {
      const a = await account();
      for (const [marker, errorCode] of [["+failed", MediaErrorCode.generationFailed], ["+refused", MediaErrorCode.contentRejected], ["+unavailable", "provider_unreachable"]] as const) {
        const outcome = await (await runner().start(a.picture({ prompt: `a cup ${marker}` }))).run();
        expect(outcome).toMatchObject({ status: "failed", file: null, credits: 0, costMicroUsd: 0, errorCode });
      }
      expect(await a.balance()).toBe(1_000);
      expect(await t.prisma.workspaceFile.count()).toBe(0);
      expect(await t.prisma.aiCall.count({ where: { kind: "image", status: "failed", costSource: "none", credits: 0 } })).toBe(3);
      expect((await state()).today.spentMicroUsd).toBe(0);
    });

    it("reads the provider's balance again when the provider says it is empty", async () => {
      const a = await account();
      const outcome = await (await runner().start(a.picture({ prompt: "a cup +nofunds" }))).run();
      expect(outcome).toMatchObject({ status: "failed", errorCode: MediaErrorCode.balanceEmpty, credits: 0 });
      expect((await state()).balance.checkedAt).not.toBeNull();
    });

    it("charges the person nothing for a file that was made and could not be kept: the cost is Orvistra's, and staff are told", async () => {
      const a = await account();
      const run = await runner().start(a.picture());
      storage().failWith = new ProviderUnavailable("storage_unavailable");
      const outcome = await run.run();
      storage().failWith = null;

      expect(outcome).toMatchObject({ status: "failed", file: null, credits: 0, costMicroUsd: SIMULATED_MEDIA_COST.image, errorCode: "media_not_stored" });
      expect(await a.balance()).toBe(1_000);
      expect((await state()).today.spentMicroUsd).toBe(SIMULATED_MEDIA_COST.image);
      expect(await t.prisma.workspaceFile.count({ where: { status: "ready" } })).toBe(0);
      expect(Number((await t.prisma.workspace.findUniqueOrThrow({ where: { id: a.workspaceId } })).storageBytes)).toBe(0);
      const alerts = (await admin.get("/v1/admin/alerts").expect(200)).body.data.alerts as Array<{ kind: string; detail: Record<string, unknown> }>;
      expect(alerts).toEqual([expect.objectContaining({ kind: "ai_call_refused", detail: expect.objectContaining({ errorCode: "media_not_stored" }) })]);
      expect((await state()).media[0]).toMatchObject({ kind: "image", made: 0, failed: 0, notKept: 1, costMicroUsd: SIMULATED_MEDIA_COST.image, credits: 0 });
    });
  });

  /** docs/features/videos.md */
  describe("making a video", () => {
    /** The simulator's low resolution: 2 cents a second, so a clip of 5 seconds is 100 credits. */
    const CLIP = SIMULATED_MEDIA_COST.videoSecondLow * 5;
    const [WIDTH, HEIGHT] = [480, 852];
    const frame = { bytes: Buffer.from("x"), mimeType: "image/png" as const };
    let poster: Buffer;

    beforeAll(async () => {
      poster = await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: "#336699" } }).png().toBuffer();
    });
    beforeEach(async () => {
      await t.setFlag("ai_video", true);
    });

    const video = (a: { accountId: string; workspaceId: string; owner: { id: string } }, prompts: string[], more: Partial<VideoAction> = {}): VideoAction => ({
      kind: "video",
      accountId: a.accountId,
      workspaceId: a.workspaceId,
      userId: a.owner.id,
      action: "video.make",
      role: "videographer",
      clips: prompts.map((prompt) => ({ prompt, input: frame })),
      seconds: 5,
      width: WIDTH,
      height: HEIGHT,
      poster,
      ...more,
    });
    const calls = () => t.prisma.aiCall.findMany({ where: { kind: "video" }, orderBy: { costMicroUsd: "desc" } });

    it("holds the whole video once, makes a clip per picture, joins them in order, and charges what each call cost", async () => {
      const a = await account();
      expect(await runner().limits("video")).toEqual({ maxInputs: 1, lastFrame: true, takesPrompt: true, seconds: { min: 5, max: 15 } });
      const run = await runner().start(video(a, ["the cup turns", "steam rises", "the camera pulls back"]));
      // Three clips at 100 credits and the join's 20: one hold.
      expect(VIDEO_JOIN_HOLD_MICRO_USD).toBe(20_000);
      expect(await a.balance()).toBe(680);
      const outcome = await run.run();

      const cost = CLIP * 3 + SIMULATED_MEDIA_COST.join;
      expect(outcome).toMatchObject({ status: "complete", credits: 302, costMicroUsd: cost, provider: "simulated", model: SIMULATED_MEDIA_MODELS.video });
      expect(outcome.errorCode).toBeUndefined();
      expect(outcome.file).toMatchObject({ kind: "generated_video", mimeType: "video/mp4", width: WIDTH, height: HEIGHT, durationMs: 15_000, hasThumbnail: true, uploadedByName: a.owner.name });
      expect(await a.balance()).toBe(698);
      expect((await state()).today.spentMicroUsd).toBe(cost);

      // Each clip from its own picture and words, at the resolution that suits the size; the join in the order given.
      expect(media().requests.map((request) => [request.kind, request.prompt, request.seconds, request.resolution, request.inputs])).toEqual([
        ["video", "the cup turns", 5, "480p", 1],
        ["video", "steam rises", 5, "480p", 1],
        ["video", "the camera pulls back", 5, "480p", 1],
      ]);
      expect(media().joins).toEqual([{ refs: [expect.stringMatching(/^simulated-clip:/), expect.stringMatching(/^simulated-clip:/), expect.stringMatching(/^simulated-clip:/)], width: WIDTH, height: HEIGHT, overlay: null, ending: null, scrub: false }]);
      expect(new Set(media().joins[0]!.refs).size).toBe(3);

      // One row per call: the clips, then the join, which carries the video's credits.
      const rows = await calls();
      expect(rows).toHaveLength(4);
      expect(rows.slice(0, 3).every((row) => row.step === "clip" && row.status === "complete" && row.costMicroUsd === CLIP && row.holdMicroUsd === CLIP && row.credits === 0 && row.costSource === "provider")).toBe(true);
      expect(rows[3]).toMatchObject({ step: null, status: "complete", action: "video.make", role: "videographer", costMicroUsd: SIMULATED_MEDIA_COST.join, holdMicroUsd: VIDEO_JOIN_HOLD_MICRO_USD, holdCredits: 320, credits: 302, costSource: "provider", errorCode: null });
      expect(new Set(rows.map((row) => row.taskId)).size).toBe(4);

      // Staff see one video made, with what all its calls cost.
      const numbers = (await state()).media[2];
      expect(numbers).toMatchObject({ kind: "video", made: 1, failed: 0, notKept: 0, costMicroUsd: cost, credits: 302 });
      expect(numbers.facts).toMatchObject({ qualities: ["480p", "720p"], maxInputs: 1, secondsMin: 5, secondsMax: 15 });
      expect(numbers.facts.prices.map((price: { unit: string }) => price.unit)).toEqual(["second", "second"]);
    });

    it("keeps the video as a file of the workspace, with its poster as its thumbnail, and sends it in parts", async () => {
      const a = await account();
      const { file } = await (await runner().start(video(a, ["the cup turns", "steam rises"]))).run();
      const address = `/v1/workspaces/${a.workspaceId}/files/${file!.id}/content`;

      const listed = (await a.browser.get(`/v1/workspaces/${a.workspaceId}/files?kind=generated_video`).expect(200)).body.data;
      expect(listed.items).toEqual([expect.objectContaining({ id: file!.id, kind: "generated_video", durationMs: 10_000, expiresAt: expect.any(String) })]);
      const files = t.app.get(Files, { strict: false });
      expect(await files.videosAmong(a.workspaceId, [file!.id, a.accountId])).toEqual(new Set([file!.id]));
      expect(await files.picturesAmong(a.workspaceId, [file!.id])).toEqual(new Set());

      const whole = await a.browser.get(address).buffer(true).expect(200);
      const bytes = whole.body as Buffer;
      expect(whole.headers).toMatchObject({ "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": String(bytes.length) });
      expect(whole.headers["content-disposition"]).toContain(".mp4");
      expect(bytes.toString("latin1", 4, 8)).toBe("ftyp");
      expect(bytes.toString("utf8")).toContain(`joined 2 clips ${WIDTH}x${HEIGHT}`);

      // A player seeks: one part, with where it is in the whole.
      const part = await a.browser.get(address).set("Range", "bytes=4-7").buffer(true).expect(206);
      expect((part.body as Buffer).toString("latin1")).toBe("ftyp");
      expect(part.headers).toMatchObject({ "content-range": `bytes 4-7/${bytes.length}`, "content-length": "4", "accept-ranges": "bytes", "content-type": "video/mp4" });
      const tail = await a.browser.get(address).set("Range", "bytes=-10").buffer(true).expect(206);
      expect(tail.headers["content-range"]).toBe(`bytes ${bytes.length - 10}-${bytes.length - 1}/${bytes.length}`);
      expect((tail.body as Buffer).equals(bytes.subarray(bytes.length - 10))).toBe(true);
      // Past the end: refused, with the size. Several parts: the whole file.
      const past = await a.browser.get(address).set("Range", `bytes=${bytes.length}-`).expect(416);
      expect(past.headers["content-range"]).toBe(`bytes */${bytes.length}`);
      expect(past.body).toMatchObject({ errorCode: "validation_failed", details: [{ field: "range", rule: "unsatisfiable" }] });
      await a.browser.get(address).set("Range", "bytes=0-1,4-7").expect(200);

      // The poster, made small.
      const small = (await a.browser.get(address).query({ variant: "thumbnail" }).buffer(true).expect(200)).body as Buffer;
      expect(await sharp(small).metadata()).toMatchObject({ format: "webp", width: 270, height: 479 });
    });

    it("one picture is one clip: it is the video, and nothing is joined", async () => {
      const a = await account();
      const run = await runner().start(video(a, ["the cup turns"]));
      expect(await a.balance()).toBe(900);
      const outcome = await run.run();
      expect(outcome).toMatchObject({ status: "complete", credits: 100, costMicroUsd: CLIP });
      expect(outcome.file).toMatchObject({ kind: "generated_video", durationMs: 5_000 });
      expect(media().joins).toHaveLength(0);
      expect(await calls()).toEqual([expect.objectContaining({ step: null, status: "complete", credits: 100, holdCredits: 100, costMicroUsd: CLIP })]);
    });

    it("its own switch: off, no video starts and pictures are still made; pictures off, videos are still made", async () => {
      const a = await account();
      await t.setFlag("ai_video", false);
      expect(await runner().available("video")).toBe(false);
      expect(await runner().limits("video")).toBeNull();
      expect(await refusal(video(a, ["the cup turns"]))).toMatchObject({ errorCode: "ai_video_closed" });
      expect(media().requests).toHaveLength(0);
      expect(await a.balance()).toBe(1_000);
      expect((await a.browser.get("/v1/flags").expect(200)).body.data).toMatchObject({ ai_video: false, ai_media: true });
      expect(await runner().available("image")).toBe(true);
      expect((await (await runner().start(a.picture())).run()).status).toBe("complete");

      await t.setFlag("ai_video", true);
      await t.setFlag("ai_media", false);
      expect(await runner().available("video")).toBe(true);
      expect(await refusal(a.picture())).toMatchObject({ errorCode: "ai_media_closed" });
      expect((await (await runner().start(video(a, ["the cup turns"]))).run()).status).toBe("complete");
    });

    it("a clip that fails ends the video: nothing is joined or kept, and the clips made are still charged", async () => {
      const a = await account();
      const outcome = await (await runner().start(video(a, ["the cup turns", "steam rises +failed", "the camera pulls back"]))).run();

      expect(outcome).toMatchObject({ status: "failed", file: null, errorCode: MediaErrorCode.generationFailed, costMicroUsd: CLIP * 2, credits: 200 });
      expect(await a.balance()).toBe(800);
      expect(media().joins).toHaveLength(0);
      expect(await t.prisma.workspaceFile.count()).toBe(0);
      expect((await state()).today.spentMicroUsd).toBe(CLIP * 2);

      const rows = await calls();
      expect(rows).toHaveLength(3);
      expect(rows.slice(0, 2).every((row) => row.step === "clip" && row.status === "complete" && row.costMicroUsd === CLIP && row.credits === 0)).toBe(true);
      // The call it ended with says why, and carries what the person paid.
      expect(rows[2]).toMatchObject({ step: null, status: "failed", errorCode: MediaErrorCode.generationFailed, costMicroUsd: 0, costSource: "none", credits: 200, holdCredits: 320, taskId: null });
      expect((await state()).media[2]).toMatchObject({ made: 0, failed: 1, notKept: 0, costMicroUsd: CLIP * 2, credits: 200 });
    });

    it("a video whose every call fails is charged nothing", async () => {
      const a = await account();
      const outcome = await (await runner().start(video(a, ["the cup turns +refused"]))).run();
      expect(outcome).toMatchObject({ status: "failed", file: null, errorCode: MediaErrorCode.contentRejected, costMicroUsd: 0, credits: 0 });
      expect(await a.balance()).toBe(1_000);
    });

    it("a join that fails ends the video the same way, with the join's reason", async () => {
      const a = await account();
      const run = await runner().start(video(a, ["the cup turns", "steam rises"]));
      media().joinFailWith = new ProviderUnavailable(MediaErrorCode.generationTimedOut, { retryable: false });
      const outcome = await run.run();
      expect(outcome).toMatchObject({ status: "failed", file: null, errorCode: MediaErrorCode.generationTimedOut, costMicroUsd: CLIP * 2, credits: 200 });
      expect(await a.balance()).toBe(800);
      const rows = await calls();
      expect(rows.map((row) => [row.step, row.status, row.costSource])).toEqual([["clip", "complete", "provider"], ["clip", "complete", "provider"], [null, "failed", "none"]]);
      expect(rows[2]).toMatchObject({ holdMicroUsd: VIDEO_JOIN_HOLD_MICRO_USD, errorCode: MediaErrorCode.generationTimedOut });
    });

    it("counts what was held for a call when the provider reports no cost for it", async () => {
      const a = await account();
      // Asked at the dearer resolution, which the simulator charges 4 cents a second for: 200 credits a clip.
      const dear = SIMULATED_MEDIA_COST.videoSecond * 5;
      const outcome = await (await runner().start(video(a, ["the cup turns +nocost", "steam rises"], { resolution: "720p" }))).run();
      expect(media().requests.every((request) => request.resolution === "720p")).toBe(true);
      expect(outcome).toMatchObject({ status: "complete", costMicroUsd: dear * 2 + SIMULATED_MEDIA_COST.join, credits: 402 });
      expect((await calls()).map((row) => row.costSource).sort()).toEqual(["provider", "provider", "rates"]);
    });

    it("refuses, before anything is held, a video the model cannot make", async () => {
      const a = await account();
      const details = async (action: VideoAction) => (await refusal(action)).details;
      expect(await details(video(a, []))).toEqual([{ field: "clips", rule: "isNotEmpty" }]);
      expect(await details(video(a, Array.from({ length: 11 }, () => "the cup turns")))).toEqual([{ field: "clips", rule: "too_many" }]);
      expect(await details(video(a, ["the cup turns", "  "]))).toEqual([{ field: "prompt", rule: "isNotEmpty" }]);
      expect(await details(video(a, ["the cup turns"], { seconds: 4 }))).toEqual([{ field: "seconds", rule: "min" }]);
      expect(await details(video(a, ["the cup turns"], { seconds: 16 }))).toEqual([{ field: "seconds", rule: "max" }]);
      expect(await details(video(a, ["the cup turns"], { resolution: "4k" }))).toEqual([{ field: "resolution", rule: "isIn" }]);
      expect(await details(video(a, ["the cup turns"], { width: 0 }))).toEqual([{ field: "width", rule: "isInt" }]);
      expect(media().requests).toHaveLength(0);
      expect(await a.balance()).toBe(1_000);
    });

    it("refuses a video the account has not the credits for whole: no clip is made", async () => {
      const a = await account({ credits: 150 });
      expect(await refusal(video(a, ["the cup turns", "steam rises"]))).toMatchObject({ errorCode: "credits_exhausted" });
      expect(media().requests).toHaveLength(0);
      expect(await a.balance()).toBe(150);
    });

    it("charges the person nothing for a video that was made and could not be kept", async () => {
      const a = await account();
      const run = await runner().start(video(a, ["the cup turns", "steam rises"]));
      storage().failWith = new ProviderUnavailable("storage_unavailable");
      const outcome = await run.run();
      storage().failWith = null;
      expect(outcome).toMatchObject({ status: "failed", file: null, credits: 0, costMicroUsd: CLIP * 2 + SIMULATED_MEDIA_COST.join, errorCode: "media_not_stored" });
      expect(await a.balance()).toBe(1_000);
      expect((await state()).media[2]).toMatchObject({ made: 0, failed: 0, notKept: 1, credits: 0 });
    });

    it("refuses a poster that is not a picture: the video is not kept", async () => {
      const a = await account();
      const outcome = await (await runner().start(video(a, ["the cup turns"], { poster: Buffer.from("not a picture") }))).run();
      expect(outcome).toMatchObject({ status: "failed", file: null, errorCode: "media_not_stored", credits: 0 });
    });

    it("lets an admin choose the video model, from the models that make a video from a picture", async () => {
      const options = (await admin.get("/v1/admin/ai-settings/models").expect(200)).body.data;
      expect(options.video).toEqual([{ model: SIMULATED_MEDIA_MODELS.video, name: "Simulated video", creator: "Orvistra tests" }]);
      expect((await save({ videoModel: SIMULATED_MEDIA_MODELS.image }, 400)).body.details).toEqual([{ field: "videoModel", rule: "unknown_model" }]);
      expect((await save({ imageModel: SIMULATED_MEDIA_MODELS.video }, 400)).body.details).toEqual([{ field: "imageModel", rule: "unknown_model" }]);
      const saved = (await save({ videoModel: "simulated-video-two" })).body.data;
      expect(saved.setting).toMatchObject({ videoModel: "simulated-video-two", imageModel: null });
      expect(saved.media[2]).toMatchObject({ kind: "video", model: "simulated-video-two", facts: expect.objectContaining({ secondsMin: 5, secondsMax: 15 }) });
      const events = await t.prisma.auditEvent.findMany({ where: { action: "ai_settings.updated" } });
      expect(events).toContainEqual(expect.objectContaining({ before: expect.objectContaining({ videoModel: null }), after: expect.objectContaining({ videoModel: "simulated-video-two" }) }));
      expect(await t.app.get(AiMediaModels, { strict: false }).refresh()).toMatchObject({ video: { status: "read" } });
    });
  });

  describe("the models, their prices and the numbers, for staff", () => {
    it("shows each kind's model with its prices once read, and the last 30 days", async () => {
      const before = (await state()).media;
      expect(before).toEqual([
        expect.objectContaining({ kind: "image", provider: "simulated", model: SIMULATED_MEDIA_MODELS.image, defaultModel: SIMULATED_MEDIA_MODELS.image, facts: null, made: 0 }),
        expect.objectContaining({ kind: "model3d", model: SIMULATED_MEDIA_MODELS.model3d, facts: null }),
        expect.objectContaining({ kind: "video", model: SIMULATED_MEDIA_MODELS.video, defaultModel: SIMULATED_MEDIA_MODELS.video, facts: null, made: 0 }),
        expect.objectContaining({ kind: "music", provider: "simulated", model: SIMULATED_MEDIA_MODELS.music, defaultModel: SIMULATED_MEDIA_MODELS.music, facts: null, made: 0 }),
        expect.objectContaining({ kind: "speech", provider: "simulated", model: SIMULATED_MEDIA_MODELS.speech, defaultModel: SIMULATED_MEDIA_MODELS.speech, facts: null, made: 0 }),
        expect.objectContaining({ kind: "transcript", provider: "simulated", model: SIMULATED_MEDIA_MODELS.transcript, defaultModel: SIMULATED_MEDIA_MODELS.transcript, facts: null, made: 0 }),
      ]);

      const a = await account();
      await (await runner().start(a.picture())).run();
      await (await runner().start(a.picture({ prompt: "a cup +failed" }))).run();
      const [image, model3d] = (await state()).media;
      expect(image).toMatchObject({ made: 1, failed: 1, notKept: 0, costMicroUsd: SIMULATED_MEDIA_COST.image, credits: 10 });
      expect(image.facts).toMatchObject({ prices: [{ microUsd: SIMULATED_MEDIA_COST.image, unit: "output", extra: false, measured: false, label: null }], qualities: [], maxInputs: 4 });
      // Nobody made a 3D model yet: its prices are read on a refresh.
      expect(model3d.facts).toBeNull();
      const refreshed = (await admin.post("/v1/admin/ai-settings/rates-refresh").expect(200)).body.data.state.media;
      expect(refreshed[1].facts.prices).toHaveLength(2);
    });

    it("lets an admin choose a model of each kind from the provider's list, read first and audited", async () => {
      const options = (await admin.get("/v1/admin/ai-settings/models").expect(200)).body.data;
      expect(options.image.map((option: { model: string }) => option.model)).toEqual([SIMULATED_MEDIA_MODELS.image, SIMULATED_TIERED_IMAGE_MODEL]);
      expect(options.model3d).toEqual([{ model: SIMULATED_MEDIA_MODELS.model3d, name: "Simulated 3D", creator: "Orvistra tests" }]);

      const saved = (await save({ imageModel: SIMULATED_TIERED_IMAGE_MODEL })).body.data;
      expect(saved.setting).toMatchObject({ imageModel: SIMULATED_TIERED_IMAGE_MODEL, model3dModel: null });
      expect(saved.media[0]).toMatchObject({ model: SIMULATED_TIERED_IMAGE_MODEL, facts: expect.objectContaining({ qualities: ["low", "high"] }) });
      const events = await t.prisma.auditEvent.findMany({ where: { action: "ai_settings.updated" } });
      expect(events).toContainEqual(expect.objectContaining({ before: expect.objectContaining({ imageModel: null }), after: expect.objectContaining({ imageModel: SIMULATED_TIERED_IMAGE_MODEL }) }));

      // Left out of a save: unchanged. Null: back to the default.
      expect((await save()).body.data.setting.imageModel).toBe(SIMULATED_TIERED_IMAGE_MODEL);
      expect((await save({ imageModel: null })).body.data.media[0].model).toBe(SIMULATED_MEDIA_MODELS.image);
    });

    it("refuses a model the provider does not offer, one of the other kind, and saves nothing while prices cannot be read", async () => {
      expect((await save({ imageModel: "simulated-missing" }, 400)).body.details).toEqual([{ field: "imageModel", rule: "unknown_model" }]);
      expect((await save({ imageModel: SIMULATED_MEDIA_MODELS.model3d }, 400)).body.details).toEqual([{ field: "imageModel", rule: "unknown_model" }]);
      expect((await save({ model3dModel: SIMULATED_MEDIA_MODELS.image }, 400)).body.details).toEqual([{ field: "model3dModel", rule: "unknown_model" }]);
      media().factsFailWith = new ProviderUnavailable("provider_status_503");
      expect((await save({ imageModel: SIMULATED_TIERED_IMAGE_MODEL }, 503)).body.errorCode).toBe("ai_unavailable");
      expect((await state()).setting).toMatchObject({ imageModel: null, model3dModel: null });
    });

    it("alerts staff when a model's price changes, and keeps the old prices when a reading fails", async () => {
      const models = t.app.get(AiMediaModels, { strict: false });
      expect(await models.refresh()).toMatchObject({ image: { status: "read", changed: false }, model3d: { status: "read", changed: false } });

      const facts = await media().facts(SIMULATED_MEDIA_MODELS.image);
      media().factsNow.set(SIMULATED_MEDIA_MODELS.image, { ...facts, prices: [{ ...facts.prices[0]!, microUsd: 25_000 }] });
      expect((await models.refresh()).image).toMatchObject({ status: "read", changed: true });
      const alerts = (await admin.get("/v1/admin/alerts").expect(200)).body.data.alerts as Array<{ kind: string; detail: Record<string, unknown> }>;
      expect(alerts).toEqual([expect.objectContaining({ kind: "ai_media_price_changed", detail: expect.objectContaining({ model: SIMULATED_MEDIA_MODELS.image, highestBefore: 10_000, highestAfter: 25_000 }) })]);

      // The next hold uses the new price.
      const a = await account();
      await runner().start(a.picture());
      expect(await a.balance()).toBe(975);

      media().factsFailWith = new ProviderUnavailable("provider_status_503");
      expect((await models.refresh()).image).toEqual({ status: "failed", errorCode: "provider_status_503" });
      expect((await state()).media[0].facts.prices[0].microUsd).toBe(25_000);
    });

    it("is for admins only", async () => {
      await t.createStaff({ username: "test-editor-1", role: "editor" });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      await editor.get("/v1/admin/ai-settings/models").expect(403);
    });
  });
});
