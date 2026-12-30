import { SAYS, SIMULATED_MEDIA_COST, type SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { AiMediaModels } from "@/modules/core/ai/domain/ai-media-models";
import { VOICE_ACTION } from "@/modules/core/ai/domain/voice-messages";
import { VOICE_BYTES_MAX } from "@/modules/core/ai/domain/voice-rules";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const recording = (words: string) => Buffer.from(`OggS ${SAYS}${words}`);

/** docs/features/ai-and-chat.md, Speaking */
describe("A spoken message (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setFlag("ai_chat", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
    t.app.get<SimulatedMediaModel>(MEDIA_MODEL).requests.length = 0;
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  const speak = (browser: Browser, workspaceId: string, bytes: Buffer) => browser.upload(`/v1/workspaces/${workspaceId}/chat/voice`, {}, { bytes, name: "voice" });

  it("becomes text, charged by its real cost, with nothing sent to a chat and nothing kept", async () => {
    const owner = await fx.account("owner-1@example.test");
    const workspaceId = owner.workspaces[0]!.id;
    const said = await speak(owner.browser, workspaceId, recording("عايز تلات بوستات")).expect(200);
    const credits = (SIMULATED_MEDIA_COST.transcriptSecond * 10) / SETTINGS.creditMicroUsd;
    expect(said.body.data).toEqual({ text: "عايز تلات بوستات", credits });
    expect(await t.prisma.chatMessage.count()).toBe(0);
    expect(await t.prisma.workspaceFile.count()).toBe(0);
    expect(await t.prisma.aiCall.findMany({ select: { action: true, kind: true, role: true, credits: true, costMicroUsd: true, status: true } })).toEqual([{ action: VOICE_ACTION, kind: "transcript", role: "chat", credits, costMicroUsd: 300, status: "complete" }]);
  });

  it("is refused for what is not a recording, is too large, or says nothing; a failure costs nothing", async () => {
    const owner = await fx.account("owner-1@example.test");
    const workspaceId = owner.workspaces[0]!.id;
    expect((await speak(owner.browser, workspaceId, Buffer.from("<html>")).expect(400)).body.errorCode).toBe("validation_failed");
    expect((await speak(owner.browser, workspaceId, Buffer.concat([Buffer.from("OggS"), Buffer.alloc(VOICE_BYTES_MAX)])).expect(413)).body.errorCode).toBe("voice_too_long");
    expect(await t.prisma.aiCall.count()).toBe(0);
    expect((await speak(owner.browser, workspaceId, recording("")).expect(422)).body.errorCode).toBe("voice_not_heard");
    expect((await speak(owner.browser, workspaceId, recording("hello +failed")).expect(503)).body.errorCode).toBe("ai_unavailable");
    expect(await t.prisma.aiCall.findFirst({ where: { status: "failed" }, select: { credits: true, costMicroUsd: true } })).toEqual({ credits: 0, costMicroUsd: 0 });
  });

  it("is offered with the default model, only while a model can be used and chat is on, and never for another account's workspace", async () => {
    const owner = await fx.account("owner-1@example.test");
    const other = await fx.account("owner-2@example.test");
    const workspaceId = owner.workspaces[0]!.id;
    const offered = async () => (await owner.browser.get(`/v1/workspaces/${workspaceId}/chat/conversations`).expect(200)).body.data.voice as boolean;
    expect(await offered()).toBe(true);
    await speak(other.browser, workspaceId, recording("hello")).expect(404);
    jest.spyOn(t.app.get(AiMediaModels, { strict: false }), "model").mockResolvedValue(null);
    expect(await offered()).toBe(false);
    expect((await speak(owner.browser, workspaceId, recording("hello")).expect(503)).body.errorCode).toBe("ai_unavailable");
    await t.setFlag("ai_chat", false);
    expect((await speak(owner.browser, workspaceId, recording("hello")).expect(403)).body.errorCode).toBe("ai_chat_closed");
  });
});
