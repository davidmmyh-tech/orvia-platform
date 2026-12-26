import sharp from "sharp";
import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import type { SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { PICTURE_WORDS_RULE } from "@/modules/core/ai/ai.module";
import { ProviderUnavailable } from "@/infra/providers/provider-error";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

/** The simulated models cost a few micro-dollars. One credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };

/** docs/features/brand-assets.md: the Designer redraws the main logo. */
describe("Brand: the Designer redraws the logo (integration)", () => {
  let t: TestApp;
  let logo: Buffer;
  const fx = accountsFixtures(() => t, { plan: true });
  const media = () => t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
  const text = () => t.app.get<SimulatedTextModel>(TEXT_MODEL);

  beforeAll(async () => {
    t = await createTestApp();
    logo = await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 20, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["brand_assets", "ai_media", "ai_chat"]) await t.setFlag(flag, true);
    media().failWith = null;
    media().requests.length = 0;
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    const admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });
  afterAll(() => t.app.close());

  async function setUp(credits = 5_000) {
    const a = await fx.account();
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    const base = `/v1/workspaces/${workspaceId}`;
    return { ...a, workspaceId, brand: `${base}/brand`, files: `${base}/files`, redraw: `${base}/brand/logo/redraw` };
  }
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;

  it("draws the brand's two logos from the uploaded one, which is never one of them and never replaced", async () => {
    const a = await setUp();
    expect((await a.browser.get(a.brand).expect(200)).body.data.redraw).toBe("open");
    expect((await a.browser.post(a.redraw).expect(409)).body.errorCode).toBe("brand_logo_missing");
    const uploaded = (await a.browser.upload(a.files, { kind: "logo", slot: "uploaded" }, { bytes: logo, name: "logo.png" }).expect(201)).body.data;
    // The upload fills neither of the brand's two logos.
    expect((await a.browser.get(a.brand).expect(200)).body.data.logos).toEqual({ uploaded, main: null, dark: null });

    const drawn = (await a.browser.post(a.redraw).expect(200)).body.data;
    expect(drawn.main).toMatchObject({ kind: "logo", mimeType: "image/png", logoSlot: "main" });
    expect(drawn.dark).toMatchObject({ kind: "logo", mimeType: "image/png", logoSlot: "dark" });
    expect(drawn).toMatchObject({ mainMissing: null, darkMissing: null });
    expect(drawn.credits).toBeGreaterThan(0);
    expect(await balance(a.accountId)).toBe(5_000 - drawn.credits);
    // The uploaded logo went to the model, once per version, and the role is the Designer's.
    expect(media().requests).toEqual([expect.objectContaining({ kind: "image", width: 1024, height: 1024, format: "png", inputs: 1 }), expect.objectContaining({ kind: "image", inputs: 1 })]);
    // A logo is its letters: the rule against words is not sent with it.
    expect(media().requests.some((request) => request.prompt!.includes(PICTURE_WORDS_RULE))).toBe(false);
    expect((await t.prisma.aiCall.findMany({ select: { action: true, role: true } })).every((call) => call.action === "brand.logo_redraw" && call.role === "designer")).toBe(true);
    // Each version has its ground taken out.
    const content = (await a.browser.get(`${a.files}/${drawn.main.id}/content`).buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done(null, Buffer.concat(chunks)));
    }).expect(200)).body as Buffer;
    expect(await sharp(content).metadata()).toMatchObject({ format: "png", hasAlpha: true });
    // Three different files, each in its own place.
    expect((await a.browser.get(a.brand).expect(200)).body.data.logos).toEqual({ uploaded, main: drawn.main, dark: drawn.dark });

    // Drawn again: the new versions take the place of the ones before, the upload stays.
    const again = (await a.browser.post(a.redraw).expect(200)).body.data;
    expect(again.main.id).not.toBe(drawn.main.id);
    await a.browser.get(`${a.files}/${drawn.main.id}/content`).expect(404);
    expect((await a.browser.get(a.brand).expect(200)).body.data.logos).toEqual({ uploaded, main: again.main, dark: again.dark });
    await a.browser.get(`${a.files}/${uploaded.id}/content`).expect(200);
  });

  it("a brand whose logo was uploaded as the main one keeps that file as the uploaded one", async () => {
    const a = await setUp();
    const old = (await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logo, name: "logo.png" }).expect(201)).body.data;
    const drawn = (await a.browser.post(a.redraw).expect(200)).body.data;
    const logos = (await a.browser.get(a.brand).expect(200)).body.data.logos;
    expect(logos.uploaded).toMatchObject({ id: old.id, logoSlot: "uploaded" });
    expect(logos.main.id).toBe(drawn.main.id);
    await a.browser.get(`${a.files}/${old.id}/content`).expect(200);
  });

  it("is the owner's and admins', and says why when it cannot draw", async () => {
    const a = await setUp(0);
    await a.browser.upload(a.files, { kind: "logo", slot: "uploaded" }, { bytes: logo, name: "logo.png" }).expect(201);
    const member = await fx.member(a.accountId, [a.workspaceId]);
    expect((await member.browser.post(a.redraw).expect(403)).body.errorCode).toBe("forbidden");

    // No credits: refused before anything is drawn.
    expect((await a.browser.post(a.redraw).expect(403)).body.errorCode).toBe("credits_exhausted");
    expect(media().requests).toHaveLength(0);

    // Credits for one version only: the main one is drawn, and the dark one says why it is not there.
    await t.prisma.creditBalance.updateMany({ data: { monthly: 5_000 } });
    const first = (await a.browser.post(a.redraw).expect(200)).body.data;
    await t.prisma.creditBalance.updateMany({ data: { monthly: first.credits / 2 } });
    const partly = (await a.browser.post(a.redraw).expect(200)).body.data;
    expect(partly.main).not.toBeNull();
    expect(partly).toMatchObject({ dark: null, mainMissing: null, darkMissing: "no_credits" });
    // The dark logo drawn before stays in its place.
    expect((await a.browser.get(a.brand).expect(200)).body.data.logos.dark.id).toBe(first.dark.id);

    // Pictures switched off: the brand says so beforehand.
    await t.setFlag("ai_media", false);
    expect((await a.browser.get(a.brand).expect(200)).body.data.redraw).toBe("unavailable");
    expect((await a.browser.post(a.redraw).expect(503)).body.errorCode).toBe("ai_unavailable");
    await t.setFlag("brand_assets", false);
    expect((await a.browser.post(a.redraw).expect(403)).body.errorCode).toBe("files_closed");
  });

  it("sets the colours and the fonts from the logo in one call, the fonts never stopping the colours", async () => {
    const a = await setUp();
    const identity = `/v1/workspaces/${a.workspaceId}/brand/identity/from-logo`;
    expect((await a.browser.get(a.brand).expect(200)).body.data.fontSuggestion).toBe("open");
    expect((await a.browser.post(identity).expect(409)).body.errorCode).toBe("brand_logo_missing");
    await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logo, name: "logo.png" }).expect(201);

    // The simulated model repeats what it was asked, which names no font: the colours are set all the same.
    expect((await a.browser.post(identity).expect(200)).body.data).toMatchObject({ colors: "set", fonts: "not_found", suggestion: null });
    const sent = text().requests.at(-1)!;
    expect(sent.images).toHaveLength(1);
    expect(sent.turns[0]!.content).toContain("Tajawal");
    expect(await balance(a.accountId)).toBeLessThan(5_000);
    expect((await a.browser.get(a.brand).expect(200)).body.data.colors).not.toHaveLength(0);

    // A model that answers: its names are kept only when they are in the list, and saved while the brand has no font.
    const answer = () =>
      jest.spyOn(text(), "stream").mockImplementationOnce(async function* () {
        yield { type: "start", taskId: "task-1" };
        yield { type: "text", text: '{"heading": "cairo", "body": "Helvetica"}' };
        yield { type: "done", finish: "stop", usage: { inputTokens: 10, outputTokens: 10, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: null } };
      });
    let stream = answer();
    expect((await a.browser.post(identity).expect(200)).body.data).toMatchObject({ colors: "set", fonts: "saved", suggestion: { heading: "Cairo", body: null } });
    stream.mockRestore();
    expect((await a.browser.get(a.brand).expect(200)).body.data.fonts).toEqual({ heading: "Cairo", body: null });

    // Fonts a person chose are never replaced: the suggestion waits for them.
    await a.browser.put(a.brand + "/fonts", { heading: "Rubik", body: "Rubik" }).expect(200);
    stream = answer();
    expect((await a.browser.post(identity).expect(200)).body.data).toMatchObject({ fonts: "suggested", suggestion: { heading: "Cairo", body: null } });
    stream.mockRestore();
    expect((await a.browser.get(a.brand).expect(200)).body.data.fonts).toEqual({ heading: "Rubik", body: "Rubik" });

    // No credits: the colours are still set, and the answer says why there are no fonts.
    await t.prisma.creditBalance.updateMany({ data: { monthly: 0, packs: 0 } });
    expect((await a.browser.post(identity).expect(200)).body.data).toMatchObject({ colors: "set", fonts: "no_credits", credits: 0 });

    const member = await fx.member(a.accountId, [a.workspaceId]);
    expect((await member.browser.post(identity).expect(403)).body.errorCode).toBe("forbidden");
  });

  it("says so when the model drew neither version", async () => {
    const a = await setUp();
    await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logo, name: "logo.png" }).expect(201);
    media().failWith = new ProviderUnavailable("provider_unreachable");
    expect((await a.browser.post(a.redraw).expect(422)).body.errorCode).toBe("brand_logo_redraw_failed");
    expect((await a.browser.get(a.brand).expect(200)).body.data.logos.dark).toBeNull();
  });
});
