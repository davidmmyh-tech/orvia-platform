import { describeAiAccountContract, type AiAccountScenario } from "../../contract/ai-account.contract";
import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderErrorCode } from "../../provider-error";
import { RUNWARE_API_URL, RunwareAccount } from "./runware-account.adapter";

const KEY = "test-runware-key-0123456789";

/** An in-memory stand-in for Runware's REST endpoint, answering `getDetails` as its documentation shows. */
function fakeRunware(scenario: AiAccountScenario | { body: unknown; status?: number }) {
  const calls: Array<{ url: string; headers: Record<string, string>; tasks: Array<Record<string, unknown>> }> = [];
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const tasks = JSON.parse(String(init?.body)) as Array<Record<string, unknown>>;
    calls.push({ url: String(url), headers: init?.headers as Record<string, string>, tasks });
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (scenario === "badKey") return json({ errors: [{ code: "invalidApiKey", message: "Invalid API key." }] }, 401);
    if (scenario === "down") return json({ errors: [{ code: "serviceOverloaded", message: "Try again." }] }, 503);
    if ("body" in scenario) return json(scenario.body, scenario.status);
    return json({
      data: [
        {
          taskType: "accountManagement",
          taskUUID: tasks[0]?.taskUUID,
          operation: "getDetails",
          organizationName: "Test Organization",
          balance: scenario.balanceUsd,
          team: [{ name: "Test Person", email: "person-1@example.test", roles: ["Owner"] }],
          apiKeys: [{ name: "Test key", apiKey: "TESTKEYTESTKEY****************", enabled: true }],
        },
      ],
    });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

const account = (fake: ReturnType<typeof fakeRunware>, log: ProviderLog = recordingLog()) => new RunwareAccount({ apiKey: KEY, log, fetch: fake.fetch, sleep: async () => undefined });

describeAiAccountContract("runware", (log, scenario) => account(fakeRunware(scenario), log));

describe("RunwareAccount", () => {
  it("sends one accountManagement getDetails task with the key as a bearer token", async () => {
    const fake = fakeRunware({ balanceUsd: 3 });
    await account(fake).balance();
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({ url: RUNWARE_API_URL, headers: { authorization: `Bearer ${KEY}` } });
    expect(fake.calls[0]?.tasks).toEqual([{ taskType: "accountManagement", taskUUID: expect.stringMatching(/^[0-9a-f-]{36}$/), operation: "getDetails" }]);
  });

  it("never logs the key, the team or the API keys of the answer", async () => {
    const log = recordingLog();
    await account(fakeRunware({ balanceUsd: 3 }), log).balance();
    await account(fakeRunware("badKey"), log)
      .balance()
      .catch(() => undefined);
    expect(log.text()).not.toContain(KEY);
    expect(log.text()).not.toContain("person-1@example.test");
    expect(log.text()).not.toContain("TESTKEYTESTKEY");
  });

  it("an answer with no balance is a bad response, not retried", async () => {
    const fake = fakeRunware({ body: { data: [{ taskType: "accountManagement" }] } });
    await expect(account(fake).balance()).rejects.toMatchObject({ errorCode: ProviderErrorCode.badResponse });
    expect(fake.calls).toHaveLength(1);
  });

  it("maps a rate limit to unavailable and another refusal to rejected, keeping Runware's code for debug", async () => {
    await expect(account(fakeRunware({ body: { errors: [{ code: "inferenceRateLimitExceeded" }] }, status: 429 })).balance()).rejects.toMatchObject({ errorCode: ProviderErrorCode.rateLimited });
    await expect(account(fakeRunware({ body: { errors: [{ code: "invalidTaskType" }] }, status: 400 })).balance()).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "invalidTaskType" });
  });
});
