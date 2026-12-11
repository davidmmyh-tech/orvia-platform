import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describeEmailProviderContract } from "../../contract/email-provider.contract";
import { recordingLog } from "../../contract/recording-log";
import { SimulatedEmailProvider } from "./simulated-email.adapter";

describeEmailProviderContract("simulated", (log) => {
  let id = 0;
  return new SimulatedEmailProvider({ log, nextId: () => `sim_${++id}` });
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
