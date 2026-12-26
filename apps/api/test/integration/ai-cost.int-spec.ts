import { AI_ACCOUNT } from "@/infra/providers/ai-account/ai-account.port";
import type { SimulatedAiAccount } from "@/infra/providers/ai-account/adapters/simulated-ai-account.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import { SIMULATED_RATES, type SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { ProviderErrorCode, ProviderUnavailable } from "@/infra/providers/provider-error";
import sharp from "sharp";
import { AppException } from "@/common/errors/app-exception";
import { AiRunner, AiSpendCheck, Chats } from "@/modules/core/ai/ai.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startChat } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** One credit covers $0.0001 (100 micro-dollars); the simulated model costs a micro-dollar a token. */
const SETTINGS = { textModel: null as string | null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
/** As a model with a cache: a cache write costs more than plain input, and the model takes both settings. */
const CACHING_RATES = { ...SIMULATED_RATES, cachedInputMicroUsdPerMTok: 100_000, cacheWriteMicroUsdPerMTok: 1_250_000, cache: true, thinking: true };

/** docs/features/ai-and-chat.md, Cost */
describe("AI cost: rates, the hold, the charge and the record of each call (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });

  const model = () => t.app.get<SimulatedTextModel>(TEXT_MODEL);
  const providerAccount = () => t.app.get<SimulatedAiAccount>(AI_ACCOUNT);

  beforeEach(async () => {
    await t.reset();
    await t.setFlag("ai_chat", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    model().ratesNow = SIMULATED_RATES;
    model().ratesFailWith = null;
    model().requests.length = 0;
    providerAccount().balanceMicroUsd = 100_000_000;
    providerAccount().failWith = null;
    providerAccount().spendByDay = {};
  });

  afterAll(() => t.app.close());

  const state = async () => (await admin.get("/v1/admin/ai-settings").expect(200)).body.data;
  async function save(body: Partial<typeof SETTINGS> = {}, status = 200) {
    const revision = (await state()).setting?.revision ?? 0;
    return admin.put("/v1/admin/ai-settings", { revision, ...SETTINGS, ...body }).expect(status);
  }
  const alerts = () => t.prisma.staffAlert.findMany({ orderBy: { raisedAt: "asc" } });

  /** An account with 100 credits, or as many as a test needs (a chat reply is held for at up to 4,096 written tokens, so a dearer model needs more). */
  async function account(credits = 100) {
    const a = await fx.account();
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * DAY_MS), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    return { ...a, workspaceId, campaigns: `/v1/workspaces/${workspaceId}/campaigns`, chat: `/v1/workspaces/${workspaceId}/chat/conversations` };
  }
  /** Sends a message in a new campaign and takes the reply: the saved reply and the call's record. */
  async function ask(a: Awaited<ReturnType<typeof account>>, content: string) {
    const { id } = await startChat(a.browser, a.workspaceId, { content });
    await a.browser.post(`${a.chat}/${id}/reply`).buffer(true).expect(200);
    const message = await t.prisma.chatMessage.findFirstOrThrow({ where: { conversationId: id, role: "assistant" } });
    const call = await t.prisma.aiCall.findFirstOrThrow({ orderBy: { createdAt: "desc" } });
    return { id, message, call };
  }
  const monthly = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;

  describe("the model's prices", () => {
    it("are read from the provider the first time the model is used, kept, and shown to staff", async () => {
      await save();
      expect((await state()).rates).toBeNull();
      const a = await account();
      expect((await a.browser.get(a.campaigns).expect(200)).body.data.replies).toBe("open");
      expect((await state()).rates).toEqual({
        model: "simulated-chat",
        inputMicroUsdPerMTok: 1_000_000,
        outputMicroUsdPerMTok: 1_000_000,
        cachedInputMicroUsdPerMTok: null,
        cacheWriteMicroUsdPerMTok: null,
        cache: false,
        fetchedAt: t.clock.now().toISOString(),
        changedAt: t.clock.now().toISOString(),
      });
    });

    it("that cannot be read refuse AI actions, and are tried again a minute later", async () => {
      await save();
      model().ratesFailWith = new ProviderUnavailable(ProviderErrorCode.unreachable);
      const a = await account();
      expect((await a.browser.get(a.campaigns).expect(200)).body.data.replies).toBe("unavailable");
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Hello" });
      expect((await a.browser.post(`${a.chat}/${id}/reply`).expect(503)).body.errorCode).toBe("ai_unavailable");

      model().ratesFailWith = null;
      expect((await a.browser.get(a.campaigns).expect(200)).body.data.replies).toBe("unavailable");
      t.clock.advance(61_000);
      expect((await a.browser.get(a.campaigns).expect(200)).body.data.replies).toBe("open");
    });

    it("read again on request: a changed price alerts staff and is what holds use from then", async () => {
      await save();
      // At three times the price a reply holds about 60 credits for what it may write, on top of its input.
      const a = await account(300);
      await ask(a, "Hello");
      t.clock.advance(60_000);

      model().ratesNow = { ...SIMULATED_RATES, outputMicroUsdPerMTok: 3_000_000 };
      const refreshed = (await admin.post("/v1/admin/ai-settings/rates-refresh").expect(200)).body.data;
      expect(refreshed).toMatchObject({ status: "read", errorCode: null, state: { rates: { outputMicroUsdPerMTok: 3_000_000, changedAt: t.clock.now().toISOString() } } });
      const raised = await alerts();
      expect(raised).toHaveLength(1);
      expect(raised[0]).toMatchObject({ kind: "ai_rate_changed", detail: { provider: "simulated", model: "simulated-chat", inputBefore: 1_000_000, inputAfter: 1_000_000, outputBefore: 1_000_000, outputAfter: 3_000_000 } });

      // The same prices again: nothing to say.
      await admin.post("/v1/admin/ai-settings/rates-refresh").expect(200);
      expect(await alerts()).toHaveLength(1);
      const { call } = await ask(a, "Hello again");
      expect(call.rateOutput).toBe(3_000_000);
    });

    it("that cannot be read on request keep the ones last read, say so with a code, and alert staff once a day", async () => {
      await save();
      const a = await account();
      await ask(a, "Hello");
      model().ratesFailWith = new ProviderUnavailable(ProviderErrorCode.unreachable);
      for (let i = 0; i < 2; i += 1) {
        const refreshed = (await admin.post("/v1/admin/ai-settings/rates-refresh").expect(200)).body.data;
        expect(refreshed).toMatchObject({ status: "failed", errorCode: "provider_unreachable", state: { rates: { inputMicroUsdPerMTok: 1_000_000 } } });
      }
      expect(await alerts()).toMatchObject([{ kind: "ai_rates_unreadable", detail: { model: "simulated-chat", errorCode: "provider_unreachable" } }]);
      expect((await a.browser.get(a.campaigns).expect(200)).body.data.replies).toBe("open");
    });
  });

  describe("the model", () => {
    it("is the provider's default until staff choose another: its prices are read first, and the change is audited", async () => {
      await save();
      expect((await state()).provider).toEqual({ name: "simulated", model: "simulated-chat", defaultModel: "simulated-chat" });
      model().ratesNow = { ...SIMULATED_RATES, outputMicroUsdPerMTok: 2_000_000 };
      await save({ textModel: "simulated-pro" });
      const now = await state();
      expect(now.setting.textModel).toBe("simulated-pro");
      expect(now.provider.model).toBe("simulated-pro");
      expect(now.rates).toMatchObject({ model: "simulated-pro", outputMicroUsdPerMTok: 2_000_000 });
      const audits = await t.prisma.auditEvent.findMany({ where: { action: "ai_settings.updated" } });
      expect(audits.map((event) => ({ before: event.before, after: event.after }))).toContainEqual({ before: { textModel: null }, after: { textModel: "simulated-pro" } });

      const a = await account(1_000);
      const { message, call } = await ask(a, "Hello");
      expect(message.model).toBe("simulated-pro");
      expect(call).toMatchObject({ model: "simulated-pro", rateOutput: 2_000_000 });
      expect(model().requests.at(-1)?.model).toBe("simulated-pro");

      await save({ textModel: null });
      expect((await state()).provider.model).toBe("simulated-chat");
    });

    it("is chosen from the text models the provider offers now", async () => {
      expect((await admin.get("/v1/admin/ai-settings/models").expect(200)).body.data).toEqual({
        text: [
          { model: "simulated-chat", name: "Simulated chat", creator: "Orvistra tests" },
          { model: "simulated-pro", name: "Simulated pro", creator: null },
        ],
        image: expect.any(Array),
        model3d: expect.any(Array),
        video: expect.any(Array),
        music: expect.any(Array),
        speech: expect.any(Array),
        transcript: expect.any(Array),
      });
      model().ratesFailWith = new ProviderUnavailable(ProviderErrorCode.unreachable);
      expect((await admin.get("/v1/admin/ai-settings/models").expect(503)).body.errorCode).toBe("ai_unavailable");
    });

    it("the provider does not offer is refused, and so is a change while its prices cannot be read; nothing is saved", async () => {
      await save();
      const refused = (await save({ textModel: "simulated-missing" }, 400)).body;
      expect(refused).toMatchObject({ errorCode: "validation_failed", details: [{ field: "textModel", rule: "unknown_model" }] });
      await save({ textModel: "not a model id" }, 400);

      model().ratesFailWith = new ProviderUnavailable(ProviderErrorCode.unreachable);
      expect((await save({ textModel: "simulated-pro" }, 503)).body.errorCode).toBe("ai_unavailable");
      expect((await state()).setting).toMatchObject({ textModel: null, revision: 1 });
      expect(await alerts()).toEqual([]);
    });
  });

  describe("a call", () => {
    it("is held for at the model's prices, charged its token counts at them, and recorded with numbers only", async () => {
      await save();
      const a = await account();
      const { message, call } = await ask(a, "Ideas for spring?");

      expect(call).toMatchObject({
        taskId: expect.stringMatching(/\S/),
        action: "chat.reply",
        accountId: a.accountId,
        workspaceId: a.workspaceId,
        provider: "simulated",
        model: "simulated-chat",
        status: "complete",
        finish: "stop",
        errorCode: null,
        costSource: "rates",
        costMicroUsd: message.costMicroUsd,
        credits: message.credits,
        inputTokens: message.inputTokens,
        outputTokens: message.outputTokens,
        cachedTokens: 0,
        rateInput: 1_000_000,
        rateOutput: 1_000_000,
        rateCachedInput: null,
        rateCacheWrite: null,
      });
      // A micro-dollar a token: the cost is the tokens. The hold covered the input estimated high and 2,048 tokens out.
      expect(call.costMicroUsd).toBe(call.inputTokens + call.outputTokens);
      expect(call.holdMicroUsd).toBe(call.inputEstimate + 4_096);
      expect(call.inputEstimate).toBeGreaterThanOrEqual(call.inputTokens);
      expect(call.holdCredits).toBe(Math.ceil(call.holdMicroUsd / 100));
      expect(call.credits).toBe(Math.ceil(call.costMicroUsd / 100));
      expect(await monthly(a.accountId)).toBe(100 - call.credits);
      expect(JSON.stringify(call)).not.toContain("spring");

      const settled = await t.prisma.creditEntry.findFirstOrThrow({ where: { kind: "settled" } });
      expect(settled.detail).toMatchObject({ costSource: "rates", taskId: call.taskId, model: "simulated-chat" });
    });

    it("is charged the provider's own cost when it reports one, whatever the rates say", async () => {
      await save();
      const a = await account();
      const { call } = await ask(a, "Hello +costed");
      expect(call.costSource).toBe("provider");
      expect(call.costMicroUsd).toBe((call.inputTokens + call.outputTokens) * 2);
      expect(call.credits).toBe(Math.ceil(call.costMicroUsd / 100));
      expect((await state()).today.spentMicroUsd).toBe(call.costMicroUsd);
    });

    it("that cost more than its hold is still charged, down to a balance of zero at most, and staff are alerted", async () => {
      await save();
      const a = await account();
      const { message, call } = await ask(a, "Hello +costly");
      expect(call.costMicroUsd).toBe(5_000_000);
      expect(call.costMicroUsd).toBeGreaterThan(call.holdMicroUsd);
      expect(await monthly(a.accountId)).toBe(0);
      expect(call.credits).toBe(100);
      expect(message.credits).toBe(100);
      const settled = await t.prisma.creditEntry.findFirstOrThrow({ where: { kind: "settled" } });
      expect(settled.detail).toMatchObject({ credits: 100, overHold: 100 - call.holdCredits });
      expect(await alerts()).toMatchObject([{ kind: "ai_cost_above_hold", detail: { model: "simulated-chat", holdMicroUsd: call.holdMicroUsd, costMicroUsd: 5_000_000 } }]);
    });

    it("stopped before the provider counted it is charged an estimate, and recorded as one", async () => {
      await save();
      const a = await account();
      const { id } = await startChat(a.browser, a.workspaceId, { content: "one two three four five" });
      const started = await t.app.get(Chats).reply({ memberId: a.ownerMember.id, accountId: a.accountId, role: "owner" as const, workspaceId: a.workspaceId }, id);
      const stop = new AbortController();
      const message = await started.run(stop.signal, () => stop.abort());
      const call = await t.prisma.aiCall.findFirstOrThrow();
      expect(call).toMatchObject({ status: "stopped", finish: null, costSource: "estimate", credits: message.credits, taskId: expect.stringMatching(/\S/) });
      // The input as held, and "Test" (4 characters, 2 tokens) at the output rate.
      expect(call.costMicroUsd).toBe(call.inputEstimate + 2);
      expect(call.costMicroUsd).toBeLessThanOrEqual(call.holdMicroUsd);
      expect((await state()).models).toMatchObject([{ model: "simulated-chat", calls: 1, estimated: 1 }]);
    });

    it("that failed is charged nothing and recorded with its code", async () => {
      await save();
      const a = await account();
      const { call } = await ask(a, "+unavailable");
      expect(call).toMatchObject({ status: "failed", finish: null, errorCode: "provider_unreachable", costSource: "none", costMicroUsd: 0, credits: 0, taskId: null });
      expect(await monthly(a.accountId)).toBe(100);
      expect((await state()).models).toEqual([]);
      expect(await alerts()).toEqual([]);
    });

    it("asks the provider to cache the system turn and not to reason, only for a model that can, and holds for a cache write", async () => {
      await save();
      const a = await account(1_000);
      const plain = await ask(a, "Hello");
      const asked = model().requests.at(-1)!;
      expect(asked).not.toHaveProperty("cache");
      expect(asked).not.toHaveProperty("thinking");

      model().ratesNow = CACHING_RATES;
      await admin.post("/v1/admin/ai-settings/rates-refresh").expect(200);
      const cached = await ask(a, "Hello");
      expect(model().requests.at(-1)).toMatchObject({ cache: "1h", thinking: "off", maxOutputTokens: 4_096 });
      expect(cached.call).toMatchObject({ rateCachedInput: 100_000, rateCacheWrite: 1_250_000 });
      expect(cached.call.holdMicroUsd).toBe(Math.ceil((cached.call.inputEstimate * 1_250_000 + 4_096 * 1_000_000) / 1_000_000));
      expect(cached.call.holdMicroUsd).toBeGreaterThan(plain.call.holdMicroUsd);
      // The system turn is the same from call to call, so the provider's cache can hit.
      const systems = model().requests.map((request) => request.turns[0]);
      expect(systems[1]).toEqual(systems[0]);
      expect(systems[0]?.role).toBe("system");
    });

    it("shows staff how much input came from the provider's cache, by model", async () => {
      await save();
      model().ratesNow = CACHING_RATES;
      const a = await account(1_000);
      const first = await ask(a, "Hello");
      const second = await ask(a, "Hello +cached");
      expect(first.call.cachedTokens).toBe(0);
      expect(second.call.cachedTokens).toBeGreaterThan(0);
      // Cached input is priced at its own rate, so the same input costs less.
      expect(second.call.costMicroUsd - second.call.outputTokens).toBeLessThan(second.call.inputTokens);
      expect((await state()).models).toEqual([
        {
          model: "simulated-chat",
          calls: 2,
          inputTokens: first.call.inputTokens + second.call.inputTokens,
          cachedTokens: second.call.cachedTokens,
          outputTokens: first.call.outputTokens + second.call.outputTokens,
          costMicroUsd: first.call.costMicroUsd + second.call.costMicroUsd,
          estimated: 0,
        },
      ]);
    });
  });

  describe("what the provider refuses", () => {
    it("for an empty balance: the balance is read at once, which closes the gate and alerts staff", async () => {
      await save();
      const a = await account();
      providerAccount().balanceMicroUsd = 0;
      const { call } = await ask(a, "Hello +nofunds");
      expect(call).toMatchObject({ status: "failed", errorCode: "ai_provider_balance_empty", credits: 0 });
      expect((await state()).today.closed).toBe("balance_empty");
      expect((await alerts()).map((alert) => alert.kind)).toEqual(["ai_balance_empty"]);
      expect((await a.browser.get(a.campaigns).expect(200)).body.data.replies).toBe("unavailable");
    });

    it("as a bad request: staff are alerted once a day with the codes, and nothing is charged", async () => {
      await save();
      const a = await account();
      await ask(a, "Hello +refused");
      const { call } = await ask(a, "Again +refused");
      expect(call).toMatchObject({ status: "failed", errorCode: "provider_invalid_request", credits: 0 });
      expect(await alerts()).toMatchObject([{ kind: "ai_call_refused", detail: { provider: "simulated", model: "simulated-chat", errorCode: "provider_invalid_request", vendorCode: "simulatedRefusal" } }]);
      expect(await monthly(a.accountId)).toBe(100);
    });
  });

  describe("the provider's bill", () => {
    const check = () => t.app.get(AiSpendCheck, { strict: false }).run();
    const dayOf = (date: Date) => date.toISOString().slice(0, 10);

    it("for the day before is compared with what was counted, by model; a gap alerts staff once", async () => {
      await save();
      const a = await account();
      // Three chats: more than the account's 100 credits cover.
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { packs: 500 } });
      const counted = (await ask(a, "Hello +costed")).call.costMicroUsd + (await ask(a, "Again +costed")).call.costMicroUsd;
      // Priced from the rates alone: not the provider's bill, so not compared.
      await ask(a, "Hello");
      const day = dayOf(t.clock.now());
      t.clock.advance(DAY_MS);

      providerAccount().spendByDay = { [day]: [{ model: "simulated-chat", costMicroUsd: counted }] };
      expect(await check()).toEqual({ status: "checked", day, models: 1, mismatches: 0 });
      expect(await alerts()).toEqual([]);

      providerAccount().spendByDay = { [day]: [{ model: "simulated-chat", costMicroUsd: counted + 50_000 }, { model: "simulated-other", costMicroUsd: 2_000_000 }] };
      expect(await check()).toEqual({ status: "checked", day, models: 2, mismatches: 2 });
      expect(await check()).toMatchObject({ mismatches: 2 });
      const raised = await alerts();
      expect(raised).toHaveLength(2);
      expect(raised.map((alert) => alert.detail)).toEqual(
        expect.arrayContaining([
          { provider: "simulated", day, model: "simulated-chat", oursMicroUsd: counted, theirsMicroUsd: counted + 50_000 },
          { provider: "simulated", day, model: "simulated-other", oursMicroUsd: 0, theirsMicroUsd: 2_000_000 },
        ]),
      );
    });

    it("that cannot be read alerts nobody: the next day's check tries again", async () => {
      await save();
      providerAccount().failWith = new ProviderUnavailable(ProviderErrorCode.unreachable);
      expect(await check()).toEqual({ status: "failed", errorCode: "provider_unreachable" });
      expect(await alerts()).toEqual([]);
    });
  });

  describe("pictures the model reads", () => {
    const runner = () => t.app.get(AiRunner, { strict: false });
    const photo = () => sharp({ create: { width: 2_000, height: 1_000, channels: 3, background: { r: 200, g: 60, b: 20 } } }).png().toBuffer();
    const action = async (a: Awaited<ReturnType<typeof account>>) => ({ accountId: a.accountId, workspaceId: a.workspaceId, action: "brief.read_photo", turns: [{ role: "user" as const, content: "what is this" }], maxOutputTokens: 50, images: [await photo()] });

    it("sends a smaller copy, holds for it as input, and charges what the call cost", async () => {
      await save();
      const a = await account();
      const run = await runner().start(await action(a));
      // Held: 4 tokens of text, 1,024 x 512 pixels at 750 a token (700), 50 tokens out: 754 micro-dollars, 8 credits.
      expect(await monthly(a.accountId)).toBe(92);
      const outcome = await run.run(new AbortController().signal, () => undefined);

      const sent = model().requests.at(-1)!.images!;
      expect(sent).toHaveLength(1);
      expect(sent[0]!.mimeType).toBe("image/jpeg");
      expect(await sharp(sent[0]!.data).metadata()).toMatchObject({ format: "jpeg", width: 1_024, height: 512 });
      // Cost: 3 tokens of text, 300 for the picture, 5 words out: 308 micro-dollars, 4 credits.
      expect(outcome).toMatchObject({ status: "complete", credits: 4, costMicroUsd: 308, inputTokens: 303 });
      expect(await monthly(a.accountId)).toBe(96);
      expect(await t.prisma.aiCall.findFirstOrThrow({ orderBy: { createdAt: "desc" } })).toMatchObject({ action: "brief.read_photo", role: null, imageCount: 1, inputEstimate: 704, inputTokens: 303, holdMicroUsd: 754, holdCredits: 8 });
      expect(await alerts()).toEqual([]);
    });

    it("high detail sends the larger copy and holds for it; the same picture twice is sent once", async () => {
      await save();
      const a = await account();
      const one = await photo();
      const run = await runner().start({ ...(await action(a)), images: [one, Buffer.from(one)], imageDetail: "high" });
      // Held: 4 + 1,640 (1,568 x 784) + 50 = 1,694 micro-dollars, 17 credits.
      expect(await monthly(a.accountId)).toBe(83);
      await run.run(new AbortController().signal, () => undefined);
      const sent = model().requests.at(-1)!.images!;
      expect(sent).toHaveLength(1);
      expect(await sharp(sent[0]!.data).metadata()).toMatchObject({ width: 1_568, height: 784 });
      expect(await t.prisma.aiCall.findFirstOrThrow({ orderBy: { createdAt: "desc" } })).toMatchObject({ imageCount: 1 });
    });

    it("an action without pictures sends none and records none", async () => {
      await save();
      const a = await account();
      const { call } = await ask(a, "hello there");
      expect(model().requests.at(-1)).not.toHaveProperty("images");
      expect(call.imageCount).toBe(0);
    });

    it("is refused before anything is held or sent when the model in use reads no pictures", async () => {
      model().ratesNow = { ...SIMULATED_RATES, images: false };
      await save();
      const a = await account();
      const error: unknown = await runner().start(await action(a)).then(() => null, (thrown: unknown) => thrown);
      expect(error).toBeInstanceOf(AppException);
      expect(error).toMatchObject({ errorCode: "ai_unavailable" });
      expect(await monthly(a.accountId)).toBe(100);
      expect(model().requests).toHaveLength(0);
    });

    it("more pictures than an action may send is a mistake in the caller, not a refusal", async () => {
      await save();
      const a = await account();
      const sizes = [10, 11, 12, 13, 14];
      const images = await Promise.all(sizes.map((side) => sharp({ create: { width: side, height: side, channels: 3, background: { r: 1, g: 2, b: 3 } } }).png().toBuffer()));
      await expect(runner().start({ ...(await action(a)), images })).rejects.toThrow("at most 4 pictures");
      expect(await monthly(a.accountId)).toBe(100);
    });
  });

  it("editors cannot read the prices again, or the models", async () => {
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    const editor = await newBrowser(t);
    await editor.signIn("test-editor-1");
    expect((await editor.post("/v1/admin/ai-settings/rates-refresh").expect(403)).body.errorCode).toBe("forbidden");
    expect((await editor.get("/v1/admin/ai-settings/models").expect(403)).body.errorCode).toBe("forbidden");
  });
});
