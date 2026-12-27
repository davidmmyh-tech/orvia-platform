import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import sharp from "sharp";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { PICTURE_WORDS_RULE } from "@/modules/core/ai/ai.module";
import { SIMULATED_MEDIA_MODELS, type SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { RUN_TASKS_QUEUE, TaskRunner } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** One credit covers $0.0001: a simulated picture is 100 credits, a 3D preview 500, a full model with materials 3,500. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const PICTURE_CREDITS = 100;
const PREVIEW_CREDITS = 500;
const FULL_CREDITS = 3_500;

/** docs/features/team-roles.md, The Product designer */
describe("The Product designer (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["ai_chat", "agents", "ai_media", "brand_assets"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
    media().requests.length = 0;
    media().factsNow.clear();
  });

  afterAll(() => t.app.close());

  const runner = () => t.app.get(TaskRunner, { strict: false });
  const media = () => t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
  const text = () => t.app.get<SimulatedTextModel>(TEXT_MODEL);
  /** The Product designer's next writing: the simulated model otherwise repeats what it was asked, which holds no shot. */
  const writes = (writing: string) =>
    jest.spyOn(text(), "stream").mockImplementationOnce(async function* () {
      yield { type: "start", taskId: "task-1" };
      yield { type: "text", text: writing };
      yield { type: "done", finish: "stop", usage: { inputTokens: 10, outputTokens: 10, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: null } };
    });
  const SHOTS = "### Product:\nNine of the product from the photo, in three rows of three, as one pack.\n\n### Picture: | square\nThe product from the photo, unchanged, on a marble counter in morning light.\n\n### Picture: | wide\nThe product from the photo, unchanged, on a linen cloth, seen from above.";
  const queue = () => t.app.get<Queue>(getQueueToken(RUN_TASKS_QUEUE), { strict: false });
  const png = (r: number) => sharp({ create: { width: 800, height: 800, channels: 3, background: { r, g: 60, b: 20 } } }).png().toBuffer();

  /** A prepared workspace with credits and `photos` product photos in its files. */
  async function setUp(photos = 2, email = "owner-1@example.test") {
    const a = await fx.account(email);
    const credits = 20_000;
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    const fileIds: string[] = [];
    for (let i = 0; i < photos; i++) fileIds.push((await a.browser.upload(`/v1/workspaces/${workspaceId}/files`, { kind: "photo" }, { bytes: await png(40 * i + 10), name: `tote-${String(i + 1)}.png`, type: "image/png" }).expect(201)).body.data.id);
    const team = `/v1/workspaces/${workspaceId}/team`;
    return { ...a, workspaceId, fileIds, team, work: `${team}/product-work`, task: (id: string) => `${team}/tasks/${id}` };
  }
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;
  const file = (id: string) => t.prisma.workspaceFile.findUniqueOrThrow({ where: { id } });

  it("is on the team from the start, is never given a plan's work, and says how many photos the models in use take", async () => {
    const a = await setUp(0);
    const roles = (await a.browser.get(a.team).expect(200)).body.data.roles as Array<{ id: string; hired: boolean }>;
    expect(roles.find((role) => role.id === "product")).toBeDefined();
    // The simulated image model takes four pictures, the 3D model eight: six at most are offered, four recommended.
    expect((await a.browser.get(`${a.work}/options`).expect(200)).body.data).toEqual({
      shots: { available: true, maxPhotos: 4, recommendedPhotos: 4 },
      model3d: { available: true, maxPhotos: 6, recommendedPhotos: 4 },
    });
    // A 3D model that takes one photo: one is offered.
    const model = SIMULATED_MEDIA_MODELS.model3d;
    media().factsNow.set(model, { ...(await media().facts(model)), maxInputs: 1 });
    await t.prisma.aiMediaModel.deleteMany({ where: { model } });
    expect((await a.browser.get(`${a.work}/options`).expect(200)).body.data.model3d).toEqual({ available: true, maxPhotos: 1, recommendedPhotos: 1 });
    await t.setFlag("ai_media", false);
    expect((await a.browser.get(`${a.work}/options`).expect(200)).body.data).toMatchObject({ shots: { available: false, maxPhotos: 0 }, model3d: { available: false } });
  });

  it("makes product shots from the photos and the note, as the Designer's work; approving keeps them in the workspace's files", async () => {
    const a = await setUp(2);
    const asked = (await a.browser.post(a.work, { make: "shots", fileIds: a.fileIds, note: "On a marble counter in morning light" }).expect(201)).body.data;
    expect(asked).toMatchObject({ role: "designer", make: "shots", campaignId: null, campaignTitle: null, sourceFileIds: a.fileIds, status: "queued", what: "On a marble counter in morning light", draft: null });
    expect((await queue().getJobs(["waiting"])).map((job) => job.data.workspaceId)).toEqual([a.workspaceId]);
    const before = await balance(a.accountId);

    writes(SHOTS);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    const made = (await a.browser.get(a.task(asked.taskId)).expect(200)).body.data;
    expect(made).toMatchObject({ status: "in_review", error: null, draft: { version: 1, preview: false } });
    // The photo shows one item and a pack is asked for: the product as it is sold is drawn first, from the photos; then each shot from that one picture.
    expect(made.draft.pictures).toHaveLength(3);
    expect(media().requests).toEqual([
      expect.objectContaining({ kind: "image", inputs: 2, prompt: expect.stringContaining("The product as it is sold, alone:") }),
      expect.objectContaining({ kind: "image", inputs: 1, prompt: expect.stringContaining("marble counter") }),
      expect.objectContaining({ kind: "image", inputs: 1, prompt: expect.stringContaining("linen cloth") }),
    ]);
    expect(await t.prisma.aiCall.count({ where: { action: "team.product_concept", status: "complete" } })).toBe(1);
    expect(await t.prisma.aiCall.count({ where: { action: "team.product_shot", status: "complete" } })).toBe(2);
    expect(before - (await balance(a.accountId))).toBeGreaterThan(100);
    const pictureId = made.draft.pictures[0].fileId as string;
    expect((await file(pictureId)).expiresAt).not.toBeNull();
    // It shows in the role's work, and counts as waiting for review in the team.
    // Every picture is the Designer's: the shots are its work, written by it under the shots' rules, and none of the Product designer's.
    expect((await a.browser.get(`${a.team}/roles/designer/outputs?status=in_review`).expect(200)).body.data.outputs.map((each: { taskId: string }) => each.taskId)).toEqual([asked.taskId]);
    expect((await a.browser.get(`${a.team}/roles/product/outputs`).expect(200)).body.data.outputs).toEqual([]);
    expect((await a.browser.get(a.team).expect(200)).body.data.roles.find((role: { id: string }) => role.id === "designer").tasks).toMatchObject({ inReview: 1 });
    expect((await t.prisma.aiCall.findMany({ select: { role: true } })).every((call) => call.role === "designer")).toBe(true);

    // A member reviews but does not save files: keeping is for those who manage them.
    const member = await fx.member(a.accountId, [a.workspaceId]);
    expect((await member.browser.post(`${a.task(asked.taskId)}/approve`, {}).expect(403)).body.errorCode).toBe("forbidden");
    expect((await file(pictureId)).expiresAt).not.toBeNull();

    const kept = (await a.browser.post(`${a.task(asked.taskId)}/approve`, {}).expect(200)).body.data;
    expect(kept.status).toBe("approved");
    expect((await file(pictureId)).expiresAt).toBeNull();
    expect((await a.browser.post(`${a.task(asked.taskId)}/approve`, {}).expect(409)).body.errorCode).toBe("task_not_in_review");
  });

  it("draws the shots straight from a photo that shows the product as it is sold: no picture of the product is made first", async () => {
    const a = await setUp(2);
    const asked = (await a.browser.post(a.work, { make: "shots", fileIds: a.fileIds, note: "On a marble counter" }).expect(201)).body.data;
    writes("### Picture: | square | Marble counter\nThe product from the photo, unchanged, on a marble counter.\n\n### Picture: | wide\nThe product from the photo, unchanged, on a linen cloth.");
    await runner().runWorkspace(a.workspaceId);
    const made = (await a.browser.get(a.task(asked.taskId)).expect(200)).body.data;
    expect(made.draft.pictures).toHaveLength(2);
    // Every shot is square, the one headed "wide" too.
    expect(await t.prisma.workspaceFile.findMany({ where: { id: { in: made.draft.pictures.map((picture: { fileId: string }) => picture.fileId) } }, select: { width: true, height: true } })).toEqual([{ width: 1024, height: 1024 }, { width: 1024, height: 1024 }]);
    // Each is named in the workspace's files: by its title, or by what was asked for.
    const names = await t.prisma.workspaceFile.findMany({ where: { id: { in: made.draft.pictures.map((picture: { fileId: string }) => picture.fileId) } }, select: { originalName: true } });
    expect(names.map((file) => file.originalName).sort()).toEqual(["Marble counter", "On a marble counter"]);
    expect(media().requests).toEqual([expect.objectContaining({ kind: "image", inputs: 2 }), expect.objectContaining({ kind: "image", inputs: 2 })]);
    expect(await t.prisma.aiCall.count({ where: { action: "team.product_concept" } })).toBe(0);
    expect(await t.prisma.aiCall.count({ where: { action: "team.product_shot", status: "complete" } })).toBe(2);
  });

  it("with no photo, takes no work: a product's picture is never drawn from words", async () => {
    const a = await setUp(1);
    for (const make of ["shots", "model3d"]) {
      const body = (await a.browser.post(a.work, { make, fileIds: [], note: "A glass jar of honey with a wooden lid, on a shelf" }).expect(400)).body;
      expect(body).toMatchObject({ errorCode: "validation_failed", details: [{ field: "fileIds", rule: "isNotEmpty" }] });
    }
    expect(await t.prisma.campaignTask.count()).toBe(0);
    expect(media().requests).toEqual([]);
  });

  it("draws and charges nothing when the Designer writes no shot: the photo does not show what was asked for", async () => {
    const a = await setUp(1);
    const asked = (await a.browser.post(a.work, { make: "shots", fileIds: a.fileIds, note: "The glass bottle on a shelf" }).expect(201)).body.data;
    writes("The photo shows a can, not the glass bottle the task asks for. A photo of the bottle is needed.");
    await runner().runWorkspace(a.workspaceId);
    expect((await a.browser.get(a.task(asked.taskId)).expect(200)).body.data).toMatchObject({ status: "failed", error: "photo_mismatch", draft: null });
    expect(media().requests).toEqual([]);
    expect(await t.prisma.aiCall.count({ where: { action: { in: ["team.product_shot", "team.product_concept"] } } })).toBe(0);
  });

  it("cuts the product out of each photo, then makes a 3D model twice: a cheap preview, and the full model once the preview is approved, from the same pictures and seed", async () => {
    const a = await setUp(3);
    const asked = (await a.browser.post(a.work, { make: "model3d", fileIds: a.fileIds }).expect(201)).body.data;
    expect(asked).toMatchObject({ make: "model3d", full: false, what: "", status: "queued" });
    let before = await balance(a.accountId);

    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    const preview = (await a.browser.get(a.task(asked.taskId)).expect(200)).body.data;
    expect(preview).toMatchObject({ status: "in_review", full: false, draft: { version: 1, preview: true, text: "", pictures: [] } });
    // A preview is a step on the way: it is not among the workspace's files.
    expect(await file(preview.draft.fileId)).toMatchObject({ kind: "generated_model", mimeType: "model/gltf-binary", working: true });
    // The product alone was drawn from each photo first, each from its one photo, and the model is made from those.
    expect(media().requests.map((request) => [request.kind, request.inputs])).toEqual([["image", 1], ["image", 1], ["image", 1], ["model3d", 3]]);
    expect(media().requests[0]!.prompt).toContain("Remove everything that is not the product");
    expect(media().requests[0]!.prompt).toContain(PICTURE_WORDS_RULE);
    expect(preview.cleanFileIds).toHaveLength(3);
    expect(preview.sourceFileIds).toEqual(a.fileIds);
    expect(before - (await balance(a.accountId))).toBe(PREVIEW_CREDITS + 3 * PICTURE_CREDITS);
    const listed = async () => ((await a.browser.get(`/v1/workspaces/${a.workspaceId}/files`).expect(200)).body.data.items as Array<{ id: string }>).map((each) => each.id);
    expect((await listed()).sort()).toEqual([...a.fileIds].sort());
    expect((await a.browser.post(`/v1/workspaces/${a.workspaceId}/files/${preview.draft.fileId}/keep`).expect(404)).body.errorCode).toBe("not_found");
    const first = media().requests.at(-1)!;
    expect(first).toMatchObject({ kind: "model3d", inputs: 3, detail: "preview", materials: false });
    expect(first.seed).toBeGreaterThan(0);

    // Another preview with no note: the same pictures of the product, a new seed, the next version.
    await a.browser.post(`${a.task(asked.taskId)}/again`, {}).expect(200);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    expect(media().requests).toHaveLength(5);
    expect(media().requests.at(-1)!.seed).not.toBe(first.seed);
    // With a note the product is drawn again from the photos, with the change, before the model.
    await a.browser.post(`${a.task(asked.taskId)}/again`, { note: "Without the price tag" }).expect(200);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    expect(media().requests.slice(5).map((request) => request.kind)).toEqual(["image", "image", "image", "model3d"]);
    expect(media().requests[5]!.prompt).toContain("Without the price tag");
    const second = media().requests.at(-1)!;
    expect(second).toMatchObject({ detail: "preview", inputs: 3 });
    const again = (await a.browser.get(a.task(asked.taskId)).expect(200)).body.data;
    expect(again.draft).toMatchObject({ version: 3, preview: true });
    expect(again.cleanFileIds).not.toEqual(preview.cleanFileIds);
    expect((await a.browser.post(`${a.task(asked.taskId)}/again`, { note: "x".repeat(1_001) }).expect(400)).body.errorCode).toBe("validation_failed");

    // Approving the preview keeps nothing yet: the full model is asked for. A member may do it.
    const member = await fx.member(a.accountId, [a.workspaceId]);
    before = await balance(a.accountId);
    const waiting = (await member.browser.post(`${a.task(asked.taskId)}/approve`, {}).expect(200)).body.data;
    expect(waiting).toMatchObject({ status: "queued", full: true, draft: { preview: true } });
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    const full = (await a.browser.get(a.task(asked.taskId)).expect(200)).body.data;
    expect(full).toMatchObject({ status: "in_review", full: true, draft: { version: 4, preview: false } });
    expect(media().requests.at(-1)).toMatchObject({ kind: "model3d", inputs: 3, detail: "full", materials: true, seed: second.seed });
    expect(before - (await balance(a.accountId))).toBe(FULL_CREDITS);
    expect(await t.prisma.aiCall.groupBy({ by: ["action"], _count: { _all: true }, orderBy: { action: "asc" } })).toEqual([
      { action: "team.product_concept", _count: { _all: 6 } },
      { action: "team.product_model", _count: { _all: 1 } },
      { action: "team.product_preview", _count: { _all: 3 } },
    ]);
    // There is no other preview of a full model.
    expect((await a.browser.post(`${a.task(asked.taskId)}/again`).expect(409)).body.errorCode).toBe("task_not_in_review");

    // Approving the full model keeps it.
    expect((await file(full.draft.fileId)).expiresAt).not.toBeNull();
    expect((await a.browser.post(`${a.task(asked.taskId)}/approve`, {}).expect(200)).body.data.status).toBe("approved");
    expect((await file(full.draft.fileId)).expiresAt).toBeNull();
    // Of everything made, only the full model is among the workspace's files.
    expect((await listed()).sort()).toEqual([...a.fileIds, full.draft.fileId].sort());
    // The previews were never saved: they go on their day.
    expect((await file(preview.draft.fileId)).expiresAt).not.toBeNull();
  });

  it("a 3D model that takes one photo is sent one", async () => {
    const a = await setUp(3);
    const model = SIMULATED_MEDIA_MODELS.model3d;
    media().factsNow.set(model, { ...(await media().facts(model)), maxInputs: 1 });
    await t.prisma.aiMediaModel.deleteMany({ where: { model } });
    await a.browser.post(a.work, { make: "model3d", fileIds: a.fileIds }).expect(201);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    // One photo is cut out, and the model is made from that one.
    expect(media().requests.slice(-2).map((request) => [request.kind, request.inputs])).toEqual([["image", 1], ["model3d", 1]]);
  });

  it("refuses an ask that lacks what it needs and another workspace's file", async () => {
    const a = await setUp(1);
    const refused = async (body: object) => (await a.browser.post(a.work, body).expect(400)).body;
    expect((await refused({ make: "shots", fileIds: a.fileIds })).details).toEqual([{ field: "note", rule: "isNotEmpty" }]);
    expect((await refused({ make: "model3d" })).details).toEqual([{ field: "fileIds", rule: "isNotEmpty" }]);
    expect((await refused({ make: "video", fileIds: a.fileIds })).errorCode).toBe("validation_failed");
    expect((await refused({ make: "model3d", fileIds: Array.from({ length: 7 }, (_, i) => `00000000-0000-4000-8000-00000000000${String(i)}`) })).errorCode).toBe("validation_failed");
    const other = await setUp(1, "owner-2@example.test");
    expect((await refused({ make: "model3d", fileIds: other.fileIds })).details).toEqual([{ field: "fileIds", rule: "exists" }]);
    expect((await other.browser.post(a.work, { make: "model3d", fileIds: other.fileIds }).expect(404)).body.errorCode).toBe("not_found");
    expect(await t.prisma.campaignTask.count()).toBe(0);

    await t.setFlag("agents", false);
    for (const call of [a.browser.post(a.work, { make: "model3d", fileIds: a.fileIds }), a.browser.get(`${a.work}/options`)]) expect((await call.expect(403)).body.errorCode).toBe("team_closed");
  });

  it("fails when the photos are gone, and is run again or discarded by the person; a plan's task is neither", async () => {
    const a = await setUp(1);
    const asked = (await a.browser.post(a.work, { make: "model3d", fileIds: a.fileIds }).expect(201)).body.data;
    await a.browser.delete(`/v1/workspaces/${a.workspaceId}/files/${a.fileIds[0]}`).expect(204);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
    expect((await a.browser.get(a.task(asked.taskId)).expect(200)).body.data).toMatchObject({ status: "failed", error: "photo_missing" });
    expect(media().requests).toEqual([]);

    expect((await a.browser.post(`${a.task(asked.taskId)}/retry`).expect(200)).body.data).toMatchObject({ status: "queued", error: null });
    expect((await a.browser.post(`${a.task(asked.taskId)}/retry`).expect(409)).body.errorCode).toBe("task_not_retryable");
    expect((await a.browser.post(`${a.task(asked.taskId)}/discard`).expect(200)).body.data.status).toBe("cancelled");
    expect((await a.browser.post(`${a.task(asked.taskId)}/discard`).expect(409)).body.errorCode).toBe("task_not_cancellable");
    // Discarded work leaves the role's list.
    expect((await a.browser.get(`${a.team}/roles/product/outputs`).expect(200)).body.data.outputs).toEqual([]);

    const other = await fx.account("owner-3@example.test");
    for (const path of ["retry", "discard", "again", "approve"]) expect((await other.browser.post(`${a.task(asked.taskId)}/${path}`, {}).expect(404)).body.errorCode).toBe("not_found");
  });

  it("waits without credits, and spends nothing until there are some", async () => {
    const a = await setUp(1);
    const asked = (await a.browser.post(a.work, { make: "model3d", fileIds: a.fileIds }).expect(201)).body.data;
    await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: 0 } });
    expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
    expect((await a.browser.get(a.task(asked.taskId)).expect(200)).body.data).toMatchObject({ status: "queued", error: "credits_exhausted" });
    await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: 5_000 } });
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    expect((await a.browser.get(a.task(asked.taskId)).expect(200)).body.data.status).toBe("in_review");
  });
});
