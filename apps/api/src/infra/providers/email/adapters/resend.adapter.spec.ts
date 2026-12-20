import type { ProviderLog } from "../../call-provider";
import { describeEmailProviderContract } from "../contract/email-provider.contract";
import { recordingLog } from "../../contract/recording-log";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { RESEND_EMAILS_URL, ResendEmailProvider } from "./resend.adapter";
import { describeEmailWebhookContract, TEST_WEBHOOK_SECRET, WEBHOOK_TEST_NOW } from "../contract/email-webhook.contract";
import { signWebhook } from "./webhook-signature";

const API_KEY = "re_test_key_not_real";

interface SentRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/**
 * An in-memory stand-in for Resend's send endpoint: checks the key, refuses `+reject`,
 * is down for `+unavailable`, and answers the same id for a repeated idempotency key.
 * `script` replaces the next answers, for status mapping tests.
 */
function fakeResend(script: Array<() => Response | Promise<Response>> = []) {
  const requests: SentRequest[] = [];
  const byKey = new Map<string, string>();
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    requests.push({ url: String(url), headers, body });

    const next = script.shift();
    if (next) return next();
    if (headers.authorization !== `Bearer ${API_KEY}`) return json(401, { statusCode: 401, name: "invalid_api_key", message: "API key is invalid" });
    const to = (body.to as string[])[0] ?? "";
    if (to.includes("+reject")) return json(422, { statusCode: 422, name: "validation_error", message: "Invalid `to` field." });
    if (to.includes("+unavailable")) return json(503, { statusCode: 503, name: "application_error", message: "Unavailable" });
    const key = headers["idempotency-key"] ?? "";
    const id = byKey.get(key) ?? `re_msg_${byKey.size + 1}`;
    byKey.set(key, id);
    return json(200, { id });
  }) as typeof globalThis.fetch;

  return { fetch, requests };
}

const noSleep = async () => undefined;

function resend(log: ProviderLog, fake = fakeResend(), replyTo?: string) {
  return new ResendEmailProvider({ apiKey: API_KEY, from: "Orvistra Test <test@mail.example.test>", replyTo, log, fetch: fake.fetch, sleep: noSleep });
}

const email = {
  to: "test-user-1@example.test",
  subject: "Test subject",
  html: "<p>Test</p>",
  text: "Test",
  idempotencyKey: "test-email-1",
  template: "verify_email",
};

describeEmailProviderContract("resend", (log) => resend(log));

/** Resend's webhook bodies (https://resend.com/docs/webhooks/event-types), trimmed to fake values. */
describeEmailWebhookContract("resend", () => ({
  provider: new ResendEmailProvider({ apiKey: API_KEY, from: "Orvistra Test <test@mail.example.test>", webhookSecret: TEST_WEBHOOK_SECRET, log: recordingLog(), now: () => WEBHOOK_TEST_NOW }),
  body: (event) => {
    const data = { email_id: "test-email-id-1", from: "test@mail.example.test", subject: "Test", created_at: "2026-01-05T08:59:00.000Z" };
    switch (event.type) {
      case "permanent_bounce":
      case "temporary_bounce":
        return JSON.stringify({
          type: "email.bounced",
          created_at: "2026-01-05T09:00:00.000Z",
          data: { ...data, to: [event.recipient], bounce: { type: event.type === "permanent_bounce" ? "Permanent" : "Transient", subType: "General", message: "Test" } },
        });
      case "complaint":
        return JSON.stringify({ type: "email.complained", created_at: "2026-01-05T09:00:00.000Z", data: { ...data, to: [event.recipient] } });
      case "suppression_removed":
        return JSON.stringify({ type: "suppression.removed", created_at: "2026-01-05T09:00:00.000Z", data: { id: "test-suppression-1", email: event.recipient, origin: "bounce", source_id: null, created_at: "2026-01-05T09:00:00.000Z" } });
      case "other":
        return JSON.stringify({ type: "email.delivered", created_at: "2026-01-05T09:00:00.000Z", data: { ...data, to: ["test-user-1@example.test"] } });
    }
  },
}));

describe("ResendEmailProvider webhooks", () => {
  it("ignores an undetermined bounce", () => {
    const provider = new ResendEmailProvider({ apiKey: API_KEY, from: "Orvistra Test <test@mail.example.test>", webhookSecret: TEST_WEBHOOK_SECRET, log: recordingLog(), now: () => WEBHOOK_TEST_NOW });
    const body = JSON.stringify({ type: "email.bounced", data: { to: ["test-user-1@example.test"], bounce: { type: "Undetermined" } } });
    expect(provider.readWebhook(signWebhook(body, TEST_WEBHOOK_SECRET, "evt_test_2", WEBHOOK_TEST_NOW))).toEqual({ kind: "ignored", eventId: "evt_test_2" });
  });
});

describe("ResendEmailProvider", () => {
  it("sends one recipient with the key, idempotency key and template tag", async () => {
    const fake = fakeResend();
    await resend(recordingLog(), fake, "test-support@example.test").send(email);

    expect(fake.requests).toHaveLength(1);
    const [request] = fake.requests;
    expect(request?.url).toBe(RESEND_EMAILS_URL);
    expect(request?.headers).toMatchObject({ authorization: `Bearer ${API_KEY}`, "idempotency-key": "test-email-1" });
    expect(request?.body).toEqual({
      from: "Orvistra Test <test@mail.example.test>",
      to: ["test-user-1@example.test"],
      subject: "Test subject",
      html: "<p>Test</p>",
      text: "Test",
      reply_to: "test-support@example.test",
      tags: [{ name: "template", value: "verify_email" }],
    });
  });

  it("sends for a store from the stores' address under its name, replying to the merchant", async () => {
    const fake = fakeResend();
    const provider = new ResendEmailProvider({ apiKey: API_KEY, from: "Orvistra Test <test@mail.example.test>", replyTo: "test-help@example.test", storesFrom: "orders@stores.example.test", log: recordingLog(), fetch: fake.fetch, sleep: noSleep });
    await provider.send({ ...email, sender: { name: 'Test "Store" <1>', replyTo: "test-owner-1@example.test" } });
    expect(fake.requests[0]!.body).toMatchObject({ from: '"Test Store 1" <orders@stores.example.test>', reply_to: "test-owner-1@example.test" });
    // With no reply address of its own, a store's email has none: never Orvistra's.
    await provider.send({ ...email, idempotencyKey: "test-email-2", sender: { name: "Test Store 1", replyTo: null } });
    expect(fake.requests[1]!.body.reply_to).toBeUndefined();
  });

  it("retries a server error with the same idempotency key, then succeeds", async () => {
    const serverError = () => new Response(JSON.stringify({ statusCode: 500, name: "application_error", message: "Test" }), { status: 500 });
    const scripted = fakeResend([serverError]);
    const log = recordingLog();
    const sent = await resend(log, scripted).send(email);

    expect(sent.providerMessageId).toBe("re_msg_1");
    expect(scripted.requests.map((request) => request.headers["idempotency-key"])).toEqual(["test-email-1", "test-email-1"]);
    expect(log.lines.map((line) => [line.level, line.fields.event, line.fields.errorCode])).toEqual([
      ["warn", ProviderEvent.callRetrying, `${ProviderErrorCode.statusPrefix}500`],
      ["info", ProviderEvent.callSucceeded, undefined],
    ]);
  });

  it("gives up after three attempts and logs the failure as an error", async () => {
    const fake = fakeResend();
    const log = recordingLog();
    const error = await resend(log, fake).send({ ...email, to: "test-user+unavailable@example.test" }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ProviderUnavailable);
    expect(fake.requests).toHaveLength(3);
    expect(log.lines.at(-1)).toMatchObject({ level: "error", fields: { event: ProviderEvent.callFailed, attempt: 3 } });
  });

  it.each([
    [401, "invalid_api_key", ProviderRejected, ProviderErrorCode.authFailed, 1],
    [403, "validation_error", ProviderRejected, ProviderErrorCode.authFailed, 1],
    [422, "validation_error", ProviderRejected, ProviderErrorCode.invalidRequest, 1],
    [409, "invalid_idempotent_request", ProviderRejected, ProviderErrorCode.invalidRequest, 1],
    [409, "concurrent_idempotent_requests", ProviderUnavailable, `${ProviderErrorCode.statusPrefix}409`, 3],
    [429, "rate_limit_exceeded", ProviderUnavailable, ProviderErrorCode.rateLimited, 3],
    [429, "daily_quota_exceeded", ProviderUnavailable, ProviderErrorCode.rateLimited, 1],
  ])("maps %i %s to %p (%s), after %i attempt(s)", async (status, name, type, errorCode, attempts) => {
    const answer = () => new Response(JSON.stringify({ statusCode: status, name, message: "Test" }), { status });
    const fake = fakeResend([answer, answer, answer]);
    const error = await resend(recordingLog(), fake).send(email).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(type);
    expect(error).toMatchObject({ errorCode, vendorCode: name });
    expect(fake.requests).toHaveLength(attempts);
  });

  it("maps a network failure and a timeout to ProviderUnavailable", async () => {
    const down = fakeResend([0, 1, 2].map(() => () => Promise.reject(new TypeError("fetch failed"))));
    await expect(resend(recordingLog(), down).send(email)).rejects.toMatchObject({ errorCode: ProviderErrorCode.unreachable });

    const slow = fakeResend([0, 1, 2].map(() => () => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))));
    await expect(resend(recordingLog(), slow).send(email)).rejects.toMatchObject({ errorCode: ProviderErrorCode.timeout });
  });

  it("refuses a success answer without a message id, without retrying", async () => {
    const fake = fakeResend([() => new Response("{}", { status: 200 })]);
    await expect(resend(recordingLog(), fake).send(email)).rejects.toMatchObject({ errorCode: ProviderErrorCode.badResponse });
    expect(fake.requests).toHaveLength(1);
  });

  it("never logs the API key", async () => {
    const log = recordingLog();
    await resend(log).send(email);
    await resend(log).send({ ...email, to: "test-user+unavailable@example.test" }).catch(() => undefined);
    expect(log.text()).not.toContain(API_KEY);
  });
});
