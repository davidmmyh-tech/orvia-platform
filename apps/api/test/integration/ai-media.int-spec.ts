import sharp from "sharp";
import { MEDIA_MODEL, MediaErrorCode } from "@/infra/providers/media/media.port";
import { SIMULATED_MEDIA_COST, SIMULATED_MEDIA_MODELS, SIMULATED_TIERED_IMAGE_MODEL, type SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { ProviderUnavailable } from "@/infra/providers/provider-error";
import { FILE_STORAGE } from "@/infra/providers/storage/file-storage.port";
import type { SimulatedStorage } from "@/infra/providers/storage/adapters/simulated-storage.adapter";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { AppException } from "@/common/errors/app-exception";
import { filesRules } from "@/modules/core/files/files.module";
import { AiMediaModels, type ImageAction, type MediaAction, MediaRunner } from "@/modules/core/ai/ai.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** One credit covers a tenth of a cent, so the simulator's cent a picture is 10 credits. */
const CREDIT_MICRO_USD = 1_000;
const SETTINGS = { textModel: null, creditMicroUsd: CREDIT_MICRO_USD, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };

/** docs/features/ai-media.md */
describe("AI media: pictures and 3D models (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });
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
    storage().failWith = null;
  });

  /** An account with 1,000 credits and room for files. */
  async function account(limits: { credits?: number; storageMb?: { unlimited: boolean; max?: number } } = {}) {
    const a = await fx.account();
    const credits = limits.credits ?? 1_000;
    await t.prisma.accountTrial.update({
      where: { accountId: a.accountId },
      data: { limits: { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: limits.storageMb ?? { unlimited: true } } },
    });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * DAY_MS), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    const picture = (more: Partial<ImageAction> = {}): ImageAction => ({ kind: "image", accountId: a.accountId, workspaceId, userId: a.owner.id, action: "design.make", prompt: "a paper cup on a table", width: 512, height: 512, format: "png", ...more });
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
      await t.prisma.accountTrial.update({ where: { accountId: poor.accountId }, data: { limits: { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 5 }, storageMb: { unlimited: true } } } });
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

  describe("the models, their prices and the numbers, for staff", () => {
    it("shows each kind's model with its prices once read, and the last 30 days", async () => {
      const before = (await state()).media;
      expect(before).toEqual([
        expect.objectContaining({ kind: "image", provider: "simulated", model: SIMULATED_MEDIA_MODELS.image, defaultModel: SIMULATED_MEDIA_MODELS.image, facts: null, made: 0 }),
        expect.objectContaining({ kind: "model3d", model: SIMULATED_MEDIA_MODELS.model3d, facts: null }),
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
