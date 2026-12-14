import type { Redis } from "ioredis";
import type { CacheOutage } from "@/infra/cache/cache-outage";
import { RedisThrottlerStorage } from "./redis-throttler.storage";

describe("RedisThrottlerStorage", () => {
  const outage = { report: jest.fn() } as unknown as CacheOutage & { report: jest.Mock };

  beforeEach(() => outage.report.mockClear());

  it("reports hits, the window and a block from one atomic count", async () => {
    const redis = { eval: jest.fn().mockResolvedValue([3, 41_200, 0]) } as unknown as Redis;
    const record = await new RedisThrottlerStorage(redis, outage).increment("ip", 60_000, 120, 0, "default");
    expect(record).toEqual({ totalHits: 3, timeToExpire: 42, isBlocked: false, timeToBlockExpire: 0 });
    expect(outage.report).not.toHaveBeenCalled();
  });

  it("lets the request through and reports it when the cache Redis does not answer", async () => {
    const down = new Error("Connection is closed.");
    const redis = { eval: jest.fn().mockRejectedValue(down) } as unknown as Redis;
    const record = await new RedisThrottlerStorage(redis, outage).increment("ip", 60_000, 120, 0, "default");
    expect(record).toEqual({ totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 });
    expect(outage.report).toHaveBeenCalledWith("rate_limit", down);
  });
});
