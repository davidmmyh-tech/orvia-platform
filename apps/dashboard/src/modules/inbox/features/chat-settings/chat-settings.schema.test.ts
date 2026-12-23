import { chatHoursSchema, DEFAULT_CHAT_HOURS } from "@orvistra/templates";
import { dayProblem } from "@orvistra/ui/lib/week-hours";
import { describe, expect, it } from "vitest";
import { chatSettingsSchema } from "./chat-settings.schema";

describe("chat settings rules", () => {
  it("gives a day's problem the same verdict as the API's schema", () => {
    const cases = [
      [{ from: "10:00", to: "18:00" }],
      [{ from: "18:00", to: "10:00" }],
      [{ from: "09:00", to: "14:00" }, { from: "13:00", to: "20:00" }],
      [{ from: "09:00", to: "13:00" }, { from: "15:00", to: "20:00" }],
    ];
    for (const spans of cases) {
      expect(chatHoursSchema.safeParse({ days: { ...DEFAULT_CHAT_HOURS.days, "1": spans } }).success).toBe(dayProblem(spans) === null);
    }
  });

  it("puts a day's problem under that day", () => {
    const result = chatSettingsSchema.safeParse({ enabled: true, hours: { days: { ...DEFAULT_CHAT_HOURS.days, "2": [{ from: "18:00", to: "10:00" }] } } });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: ["hours", "days", "2"], message: "ui.hours.error.ends_before_start" });
  });
});
