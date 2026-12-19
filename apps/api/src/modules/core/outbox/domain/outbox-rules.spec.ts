import { failureCode, OutboxFailure, retryDelay } from "./outbox-rules";

describe("outbox rules", () => {
  it("waits longer after each failure, up to an hour", () => {
    expect([1, 2, 3, 4].map(retryDelay)).toEqual([5_000, 10_000, 20_000, 40_000]);
    expect(retryDelay(30)).toBe(3_600_000);
    expect(retryDelay(0)).toBe(5_000);
  });

  it("keeps a failure as a stable code", () => {
    expect(failureCode(new OutboxFailure("sites_status_503"))).toBe("sites_status_503");
    const timeout = new Error("slow");
    timeout.name = "TimeoutError";
    expect(failureCode(timeout)).toBe("timeout");
    expect(failureCode(new Error("connect ECONNREFUSED 10.0.0.1"))).toBe("error");
    expect(failureCode("nothing")).toBe("error");
  });
});
