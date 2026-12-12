import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describeEmailProviderContract } from "../../contract/email-provider.contract";
import { describeEmailWebhookContract, TEST_WEBHOOK_SECRET, WEBHOOK_TEST_NOW } from "../../contract/email-webhook.contract";
import { recordingLog } from "../../contract/recording-log";
import { ProviderRejected } from "../../provider-error";
import { SimulatedEmailProvider, type SimulatedWebhookBody } from "./simulated-email.adapter";

describeEmailProviderContract("simulated", (log) => {
  let id = 0;
  return new SimulatedEmailProvider({ log, nextId: () => `sim_${++id}` });
});

describeEmailWebhookContract("simulated", () => ({
  provider: new SimulatedEmailProvider({ log: recordingLog(), webhookSecret: TEST_WEBHOOK_SECRET, now: () => WEBHOOK_TEST_NOW }),
  body: (event) => {
    const body: SimulatedWebhookBody =
      event.type === "permanent_bounce" || event.type === "temporary_bounce"
        ? { type: "bounced", permanent: event.type === "permanent_bounce", recipients: [event.recipient] }
        : event.type === "complaint"
          ? { type: "complained", recipients: [event.recipient] }
          : event.type === "suppression_removed"
            ? { type: "unsuppressed", recipients: [event.recipient] }
            : { type: "delivered", recipients: [] };
    return JSON.stringify(body);
  },
}));

describe("SimulatedEmailProvider webhooks", () => {
  it("signs its own webhooks so the API can read them", () => {
    const provider = new SimulatedEmailProvider({ log: recordingLog(), webhookSecret: TEST_WEBHOOK_SECRET, now: () => WEBHOOK_TEST_NOW });
    const request = provider.webhook({ type: "bounced", recipients: ["test-user-1@example.test"] }, "sim_evt_1");
    expect(provider.readWebhook(request)).toEqual({ kind: "bounced", eventId: "sim_evt_1", recipients: ["test-user-1@example.test"] });
  });

  it("refuses every webhook without a secret", () => {
    const signed = new SimulatedEmailProvider({ log: recordingLog(), webhookSecret: TEST_WEBHOOK_SECRET, now: () => WEBHOOK_TEST_NOW }).webhook({ type: "complained", recipients: ["test-user-1@example.test"] });
    expect(() => new SimulatedEmailProvider({ log: recordingLog(), now: () => WEBHOOK_TEST_NOW }).readWebhook(signed)).toThrow(ProviderRejected);
  });
});

describe("SimulatedEmailProvider", () => {
  const email = {
    to: "test-user-1@example.test",
    subject: "Test subject",
    html: "<p>Test</p>",
    text: "Test",
    idempotencyKey: "test-email-1",
    template: "test_template",
  };

  it("keeps sent emails in the outbox, once per key", async () => {
    const provider = new SimulatedEmailProvider({ log: recordingLog(), nextId: () => "sim_1" });
    await provider.send(email);
    await provider.send(email);
    expect(provider.sentTo("test-user-1@example.test")).toEqual([{ ...email, providerMessageId: "sim_1" }]);
  });

  it("does not keep refused emails", async () => {
    const provider = new SimulatedEmailProvider({ log: recordingLog() });
    await provider.send({ ...email, to: "test-user+reject@example.test" }).catch(() => undefined);
    expect(provider.outbox).toEqual([]);
  });

  it("writes each email to the outbox folder when one is set", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "orvia-outbox-"));
    try {
      const provider = new SimulatedEmailProvider({ log: recordingLog(), outboxDir: dir, nextId: () => "sim_1" });
      await provider.send(email);
      const written = JSON.parse(await readFile(path.join(dir, "sim_1.json"), "utf8"));
      expect(written).toEqual({ ...email, providerMessageId: "sim_1" });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
