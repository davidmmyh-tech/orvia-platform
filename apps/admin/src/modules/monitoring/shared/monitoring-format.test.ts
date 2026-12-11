import { describe, expect, it } from "vitest";
import { formatMemory, formatPercent, formatSeconds, formatUptime } from "./monitoring-format";

describe("monitoring formats", () => {
  it("shows the two largest parts of an uptime", () => {
    expect(formatUptime(3 * 86_400 + 4 * 3_600 + 59, "en")).toBe("3d 4h");
    expect(formatUptime(5 * 60 + 12, "en")).toBe("5m 12s");
    expect(formatUptime(7_200, "en")).toBe("2h");
    expect(formatUptime(0, "en")).toBe("0s");
  });

  it("switches memory to GB from 1024 MB", () => {
    expect(formatMemory(512, "en")).toBe("512 MB");
    expect(formatMemory(2048, "en")).toBe("2 GB");
  });

  it("formats percents and rule durations", () => {
    expect(formatPercent(12.5, "en")).toBe("12.5%");
    expect(formatSeconds(300, "en")).toBe("5 min");
    expect(formatSeconds(45, "en")).toBe("45 sec");
  });

  it("uses the reader's language", () => {
    expect(formatPercent(50, "ar")).not.toBe("50%");
  });
});
